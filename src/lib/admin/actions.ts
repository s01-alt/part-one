"use server";

/**
 * Admin actions. Each checks the admin's permission (lib/auth/permissions.ts)
 * and writes an audit-log entry.
 */
import { revalidatePath, updateTag } from "next/cache";
import { db } from "@/lib/db/client";
import { getCurrentUser } from "@/lib/auth/session";
import { can, type Permission } from "@/lib/auth/permissions";
import { newId, uniqueSlug } from "@/lib/ids";
import { TAGS } from "@/lib/data/tags";
import { fail, ok, type ActionResult } from "@/lib/actions-result";
import { nairaToKobo } from "@/lib/format";
import { adminRefund, markOrderPaid } from "@/lib/orders/service";
import { audit, notify, notifyBrand } from "@/lib/server/audit";
import { rateToBps } from "@/lib/server/settings";
import type { User } from "@/lib/types";

async function admin(permission: Permission): Promise<User | null> {
  const user = await getCurrentUser();
  return user && can(user, permission) ? user : null;
}

const TONES = ["#F2C230", "#C9A27E", "#A9C3E6", "#E8A6B8", "#5C6342", "#E0612F", "#8C8C88", "#C9B48E"];

// ---------------------------------------------------------------------------
// Brand applications
// ---------------------------------------------------------------------------

export async function reviewApplicationAction(applicationId: string, decision: "under_review" | "approved" | "rejected", note = ""): Promise<ActionResult> {
  const actor = await admin("admin.sellers.review");
  if (!actor) return fail("You don't have permission to review brands.");
  const app = await db().sellerApplication.findUnique({ where: { id: applicationId }, include: { user: true } });
  if (!app) return fail("Application not found.");
  if (app.status === "approved" || app.status === "rejected") return fail(`Already ${app.status}.`);

  if (decision === "under_review") {
    await db().sellerApplication.update({ where: { id: app.id }, data: { status: "under_review" } });
    await notify(app.userId, { type: "seller_application", title: "Your application is being reviewed", body: `We're looking at ${app.brandName}.`, href: "/sell/apply" });
  } else if (decision === "rejected") {
    await db().sellerApplication.update({ where: { id: app.id }, data: { status: "rejected", decisionNote: note.slice(0, 500) || null, reviewedBy: actor.id, reviewedAt: new Date() } });
    await notify(app.userId, { type: "seller_application", title: "Application not approved", body: note || `We can't approve ${app.brandName} right now.`, href: "/sell/apply" });
  } else {
    if (app.user.sellerBrandId) return fail("This applicant already runs a brand (one login per brand).");
    await db().$transaction(async (tx) => {
      const slug = await uniqueSlug(app.brandName, async (s) => Boolean(await tx.brand.findUnique({ where: { slug: s } })));
      const brandId = newId("brd");
      await tx.brand.create({
        data: {
          id: brandId,
          slug,
          name: app.brandName,
          description: app.description,
          city: app.location,
          tone: TONES[Math.floor(Math.random() * TONES.length)],
          socials: app.instagram ? { instagram: app.instagram } : {},
          deliveryAreas: app.deliveryAreas,
        },
      });
      await tx.user.update({ where: { id: app.userId }, data: { sellerBrandId: brandId } });
      await tx.sellerApplication.update({ where: { id: app.id }, data: { status: "approved", brandId, reviewedBy: actor.id, reviewedAt: new Date() } });
      await notify(app.userId, { type: "seller_application", title: `${app.brandName} is approved`, body: "Your seller dashboard is ready. Add your first product.", href: "/seller" }, tx);
    });
    updateTag(TAGS.catalog);
  }
  await audit(actor.id, `application.${decision}`, "seller_application", app.id, { note });
  revalidatePath("/admin/sellers");
  return ok(decision === "approved" ? "Approved — storefront created" : decision === "rejected" ? "Rejected" : "Marked under review");
}

export async function setBrandStatusAction(brandId: string, status: "approved" | "suspended"): Promise<ActionResult> {
  const actor = await admin("admin.sellers.suspend");
  if (!actor) return fail("You don't have permission.");
  const brand = await db().brand.update({ where: { id: brandId }, data: { status } }).catch(() => null);
  if (!brand) return fail("Brand not found.");
  await notifyBrand(brandId, { type: "moderation", title: status === "suspended" ? "Your brand is suspended" : "Your brand is active again", body: status === "suspended" ? "Your products are hidden. Contact Part One." : "Your products are visible again.", href: "/seller" });
  await audit(actor.id, `brand.${status}`, "brand", brandId);
  updateTag(TAGS.catalog);
  updateTag(TAGS.posts);
  updateTag(TAGS.brand(brand.slug));
  revalidatePath("/admin/sellers");
  return ok(status === "suspended" ? "Suspended — products hidden" : "Reinstated");
}

// ---------------------------------------------------------------------------
// Products and moderation
// ---------------------------------------------------------------------------

export async function setProductRemovedAction(productId: string, removed: boolean, reason = ""): Promise<ActionResult> {
  const actor = await admin("admin.products.manage");
  if (!actor) return fail("You don't have permission.");
  const product = await db().product.update({
    where: { id: productId },
    data: removed ? { status: "removed", removedReason: reason.slice(0, 300) || "Removed by Part One" } : { status: "inactive", removedReason: null },
  }).catch(() => null);
  if (!product) return fail("Product not found.");
  await notifyBrand(product.brandId, {
    type: "moderation",
    title: removed ? `${product.name} was removed` : `${product.name} was restored`,
    body: removed ? product.removedReason ?? "" : "It's inactive: turn it on in your products when ready.",
    href: "/seller/products",
  });
  await audit(actor.id, removed ? "product.remove" : "product.restore", "product", productId, { reason });
  updateTag(TAGS.catalog);
  updateTag(TAGS.product(product.slug));
  revalidatePath("/admin/products");
  return ok(removed ? "Removed" : "Restored (inactive)");
}

/** "actioned" removes the reported content; "dismissed" leaves it. */
export async function resolveReportAction(reportId: string, decision: "actioned" | "dismissed"): Promise<ActionResult> {
  const actor = await admin("admin.moderation.manage");
  if (!actor) return fail("You don't have permission.");
  const report = await db().report.findUnique({ where: { id: reportId } });
  if (!report) return fail("Report not found.");
  if (report.status !== "open") return fail(`Already ${report.status}.`);

  if (decision === "actioned") {
    const now = new Date();
    if (report.targetType === "product") {
      const p = await db().product.update({ where: { id: report.targetId }, data: { status: "removed", removedReason: `Removed after a report (${report.reason})` } }).catch(() => null);
      if (p) {
        await notifyBrand(p.brandId, { type: "moderation", title: `${p.name} was removed`, body: `Reported as ${report.reason}.`, href: "/seller/products" });
        updateTag(TAGS.product(p.slug));
      }
    } else if (report.targetType === "comment") {
      const c = await db().productComment.findUnique({ where: { id: report.targetId }, include: { product: { select: { slug: true } } } });
      if (c && !c.hiddenAt) {
        await db().$transaction([
          db().productComment.update({ where: { id: c.id }, data: { hiddenAt: now } }),
          db().product.update({ where: { id: c.productId }, data: { commentCount: { decrement: 1 } } }),
        ]);
        updateTag(TAGS.product(c.product.slug));
      }
    } else if (report.targetType === "post_comment") {
      const c = await db().postComment.findUnique({ where: { id: report.targetId } });
      if (c && !c.hiddenAt) {
        await db().$transaction([
          db().postComment.update({ where: { id: c.id }, data: { hiddenAt: now } }),
          db().brandPost.update({ where: { id: c.postId }, data: { commentCount: { decrement: 1 } } }),
        ]);
        updateTag(TAGS.posts);
      }
    } else if (report.targetType === "review") {
      const r = await db().review.update({ where: { id: report.targetId }, data: { removedAt: now }, include: { product: { select: { slug: true } } } }).catch(() => null);
      if (r) updateTag(TAGS.product(r.product.slug));
    } else if (report.targetType === "brand") {
      const b = await db().brand.update({ where: { id: report.targetId }, data: { status: "suspended" } }).catch(() => null);
      if (b) updateTag(TAGS.brand(b.slug));
    }
    updateTag(TAGS.catalog);
  }
  await db().report.update({ where: { id: reportId }, data: { status: decision } });
  await audit(actor.id, `report.${decision}`, "report", reportId);
  revalidatePath("/admin/moderation");
  return ok(decision === "actioned" ? "Content removed" : "Dismissed");
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export async function updateSettingsAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const actor = await admin("admin.settings.manage");
  if (!actor) return fail("You don't have permission.");
  const commission = Number(fd.get("commission"));
  const vat = Number(fd.get("vat"));
  const maxReferral = Number(fd.get("maxReferral"));
  for (const [label, v] of [["Commission", commission], ["VAT", vat], ["Max referral discount", maxReferral]] as const) {
    if (!Number.isFinite(v) || v < 0 || v > 50) return fail(`${label} must be between 0% and 50%.`);
  }
  await db().platformSettings.upsert({
    where: { id: "default" },
    update: { commissionRateBps: rateToBps(commission / 100), vatRateBps: rateToBps(vat / 100), maxReferralDiscountBps: rateToBps(maxReferral / 100), updatedBy: actor.id },
    create: { id: "default", commissionRateBps: rateToBps(commission / 100), vatRateBps: rateToBps(vat / 100), maxReferralDiscountBps: rateToBps(maxReferral / 100), updatedBy: actor.id },
  });
  await audit(actor.id, "settings.update", "platform_settings", "default", { commission, vat, maxReferral });
  revalidatePath("/admin/settings");
  return ok("Saved. New orders use these rates; past orders keep theirs.");
}

// ---------------------------------------------------------------------------
// Phone checks (WhatsApp, by hand in v1)
// ---------------------------------------------------------------------------

export async function reviewPhoneAction(checkId: string, decision: "verified" | "rejected"): Promise<ActionResult> {
  const actor = await admin("admin.users.manage");
  if (!actor) return fail("You don't have permission.");
  const check = await db().phoneVerification.findUnique({ where: { id: checkId } });
  if (!check || check.status !== "pending") return fail("Already reviewed.");
  await db().$transaction(async (tx) => {
    await tx.phoneVerification.update({ where: { id: check.id }, data: { status: decision, reviewedBy: actor.id, reviewedAt: new Date() } });
    if (decision === "verified") {
      await tx.user.updateMany({ where: { id: check.userId, phone: check.phone }, data: { phoneVerifiedAt: new Date() } });
    }
    await notify(check.userId, { type: "moderation", title: decision === "verified" ? "Phone number verified" : "Phone number not verified", body: decision === "verified" ? `${check.phone} is verified.` : `We couldn't verify ${check.phone}. Send the code again on WhatsApp.`, href: "/account" }, tx);
    await audit(actor.id, `phone.${decision}`, "user", check.userId, { phone: check.phone }, tx);
  });
  revalidatePath("/admin/users");
  return ok(decision === "verified" ? "Verified" : "Rejected");
}

export async function setUserStatusAction(userId: string, status: "active" | "suspended"): Promise<ActionResult> {
  const actor = await admin("admin.users.manage");
  if (!actor) return fail("You don't have permission.");
  if (userId === actor.id) return fail("You can't suspend yourself.");
  await db().user.update({ where: { id: userId }, data: { status } });
  if (status === "suspended") await db().session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  await audit(actor.id, `user.${status}`, "user", userId);
  revalidatePath("/admin/users");
  return ok(status === "suspended" ? "Suspended and signed out" : "Reactivated");
}

/** Grant or remove an admin role. Founders only; the user's sessions are revoked so the change applies at once. */
export async function setAdminRoleAction(userId: string, role: "" | "founder" | "report_manager" | "developer"): Promise<ActionResult> {
  const actor = await admin("admin.roles.manage");
  if (!actor) return fail("You don't have permission.");
  if (userId === actor.id) return fail("You can't change your own access.");
  const target = await db().user.findUnique({ where: { id: userId } });
  if (!target) return fail("User not found.");
  if (target.sellerBrandId) return fail("A brand account can't also be an admin (one login per brand).");
  await db().user.update({ where: { id: userId }, data: { adminRole: role || null } });
  await db().session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  await audit(actor.id, "user.admin_role", "user", userId, { from: target.adminRole, to: role || null });
  revalidatePath("/admin/users");
  return ok("Access updated");
}

// ---------------------------------------------------------------------------
// Payments, refunds, payouts
// ---------------------------------------------------------------------------

/** Manual confirmation: an admin has checked the money arrived (e.g. in the Paystack dashboard). */
export async function confirmPaymentAction(reference: string): Promise<ActionResult> {
  const actor = await admin("admin.orders.manage");
  if (!actor || actor.adminRole !== "founder") return fail("Only a founder can confirm payments by hand.");
  const res = await markOrderPaid(reference, { source: "admin", actorId: actor.id });
  if (!res.ok) return fail(res.error);
  updateTag(TAGS.catalog);
  revalidatePath(`/admin/orders/${res.orderId}`);
  return ok(res.alreadyPaid ? "Already paid" : "Marked paid");
}

export async function refundSellerOrderAction(orderId: string, sellerOrderId: string): Promise<ActionResult> {
  const actor = await admin("admin.refunds.issue");
  if (!actor) return fail("You don't have permission.");
  const res = await adminRefund(actor, sellerOrderId);
  if (!res.ok) return fail(res.error ?? "Couldn't refund.");
  updateTag(TAGS.catalog);
  revalidatePath(`/admin/orders/${orderId}`);
  return ok("Refund recorded. Send the money back by hand until payments are live.");
}

/** Records a payout an admin has already sent by bank transfer (D-024). Never more than the brand's available balance. */
export async function recordPayoutAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const actor = await admin("admin.payouts.manage");
  if (!actor) return fail("You don't have permission.");
  const brandId = String(fd.get("brandId") ?? "");
  const amount = nairaToKobo(Number(fd.get("amount")));
  const reference = String(fd.get("reference") ?? "").trim().slice(0, 80);
  const note = String(fd.get("note") ?? "").trim().slice(0, 120);
  if (!(amount > 0)) return fail("Enter an amount above ₦0.");
  if (!reference) return fail("Enter the bank transfer reference.");

  const result = await db().$transaction(async (tx) => {
    const sum = await tx.ledgerEntry.aggregate({ where: { brandId, state: "available" }, _sum: { amount: true } });
    const available = sum._sum.amount ?? 0;
    if (amount > available) return fail(`That's more than the brand's available balance (₦${(available / 100).toLocaleString("en-NG")}).`);
    // Settle available entries oldest first, splitting the last one if needed.
    let left = amount;
    const entries = await tx.ledgerEntry.findMany({ where: { brandId, state: "available" }, orderBy: { createdAt: "asc" } });
    for (const e of entries) {
      if (left <= 0) break;
      if (e.amount <= left) {
        await tx.ledgerEntry.update({ where: { id: e.id }, data: { state: "settled" } });
        left -= e.amount;
      } else {
        await tx.ledgerEntry.update({ where: { id: e.id }, data: { amount: e.amount - left } });
        await tx.ledgerEntry.create({ data: { id: newId("led"), brandId, sellerOrderId: e.sellerOrderId, type: e.type, amount: left, state: "settled", description: `${e.description} (part paid out)` } });
        left = 0;
      }
    }
    const payoutId = newId("po");
    await tx.payout.create({ data: { id: payoutId, brandId, amount, reference, note, createdBy: actor.id } });
    await tx.ledgerEntry.createMany({
      data: [
        { id: newId("led"), brandId, type: "payout", amount: -amount, state: "settled", description: `Payout ${reference}${note ? ` · ${note}` : ""}` },
        { id: newId("led"), brandId, type: "adjustment", amount, state: "settled", description: `Released for payout ${reference}` },
      ],
    });
    await notifyBrand(brandId, { type: "payout", title: "Payout sent", body: `₦${(amount / 100).toLocaleString("en-NG")} sent by Part One (${reference}).`, href: "/seller/payouts" }, tx);
    await audit(actor.id, "payout.record", "brand", brandId, { amount, reference }, tx);
    return ok("Payout recorded");
  });
  revalidatePath("/admin/payments");
  return result;
}
