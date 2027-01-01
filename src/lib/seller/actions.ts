"use server";

/**
 * Brand actions. Every action checks that the signed-in user runs the brand
 * that owns the record (one login per brand, D-030). Anyone can apply; an
 * admin approves each brand by hand.
 */
import { revalidatePath, updateTag } from "next/cache";
import { db } from "@/lib/db/client";
import { getCurrentUser } from "@/lib/auth/session";
import { newId, uniqueSlug } from "@/lib/ids";
import { TAGS } from "@/lib/data/tags";
import { fail, ok, type ActionResult } from "@/lib/actions-result";
import { nairaToKobo } from "@/lib/format";
import { advanceSellerOrder } from "@/lib/orders/service";
import { normaliseNigerianPhone } from "@/lib/orders/service";
import { audit, notifyFounders } from "@/lib/server/audit";
import { getSettings, rateToBps } from "@/lib/server/settings";
import { UploadError, savePhoto } from "@/lib/server/storage";
import { LAGOS_AREAS, PRODUCT_TYPES, STYLE_TAGS, type SellerOrderStatus, type User } from "@/lib/types";

const MAX_IMAGES = 5;

async function currentSeller(): Promise<(User & { sellerBrandId: string }) | null> {
  const user = await getCurrentUser();
  if (!user?.sellerBrandId) return null;
  const brand = await db().brand.findUnique({ where: { id: user.sellerBrandId }, select: { status: true } });
  if (brand?.status !== "approved") return null; // suspended brands can't change anything
  return user as User & { sellerBrandId: string };
}

const areasFrom = (values: FormDataEntryValue[]) => values.map(String).filter((a) => (LAGOS_AREAS as readonly string[]).includes(a));
const text = (fd: FormData, key: string, max = 200) => String(fd.get(key) ?? "").trim().slice(0, max);

// ---------------------------------------------------------------------------
// Application
// ---------------------------------------------------------------------------

export async function submitApplicationAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return fail("Sign in first.");
  if (user.sellerBrandId) return fail("Your account already runs a brand (one login per brand).");
  const open = await db().sellerApplication.findFirst({ where: { userId: user.id, status: { in: ["pending", "under_review"] } } });
  if (open) return fail("You already have an application waiting for review.");

  const brandName = text(fd, "brandName", 80);
  const location = text(fd, "location", 80);
  const contactName = text(fd, "contactName", 80);
  const email = text(fd, "email", 254).toLowerCase();
  const phone = normaliseNigerianPhone(text(fd, "phone", 30));
  const description = text(fd, "description", 2000);
  const deliveryAreas = areasFrom(fd.getAll("deliveryAreas"));
  const styles = fd.getAll("styles").map(String).filter((s) => (STYLE_TAGS as readonly string[]).includes(s));
  const instagram = text(fd, "instagram", 60).replace(/^@/, "");
  const catalogueUrl = text(fd, "catalogueUrl", 500);

  if (brandName.length < 2) return fail("Enter your brand name.");
  if (location.length < 2) return fail("Tell us where you're based.");
  if (!phone) return fail("Enter a Nigerian mobile number.");
  if (description.length < 10) return fail("Tell us a bit more about your brand.");
  if (!deliveryAreas.length) return fail("Pick at least one Lagos area you deliver to.");
  if (catalogueUrl && !/^https?:\/\//.test(catalogueUrl)) return fail("The photo link must start with https://");
  if (fd.get("agree") !== "on") return fail("Confirm your products are original and you agree to the seller terms.");

  const id = newId("app");
  await db().sellerApplication.create({
    data: { id, userId: user.id, brandName, contactName: contactName || user.name, email: email || user.email, phone, location, deliveryAreas, instagram: instagram || null, description, styles, catalogueUrl: catalogueUrl || null },
  });
  await notifyFounders({ type: "seller_application", title: `New brand application: ${brandName}`, body: `${location} · delivers to ${deliveryAreas.length} areas`, href: "/admin/sellers" });
  revalidatePath("/sell/apply");
  return ok("Application received");
}

// ---------------------------------------------------------------------------
// Store settings
// ---------------------------------------------------------------------------

export async function updateStoreAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await currentSeller();
  if (!user) return fail("Only an approved brand can do this.");
  const name = text(fd, "name", 80);
  const deliveryAreas = areasFrom(fd.getAll("deliveryAreas"));
  const deliveryNaira = Number(fd.get("defaultDeliveryCost") ?? 0);
  if (name.length < 2) return fail("Enter your brand name.");
  if (!deliveryAreas.length) return fail("Pick at least one Lagos area you deliver to.");
  if (!Number.isFinite(deliveryNaira) || deliveryNaira < 0 || deliveryNaira > 200_000) return fail("Enter a delivery cost between ₦0 and ₦200,000.");

  const data: Record<string, unknown> = {
    name,
    city: text(fd, "city", 80) || "Lagos",
    tagline: text(fd, "tagline", 120),
    description: text(fd, "description", 2000),
    socials: {
      instagram: text(fd, "instagram", 80) || undefined,
      tiktok: text(fd, "tiktok", 80) || undefined,
      x: text(fd, "x", 80) || undefined,
      website: text(fd, "website", 200) || undefined,
    },
    defaultDeliveryCost: nairaToKobo(deliveryNaira),
    deliveryAreas,
  };
  try {
    const logo = fd.get("logo");
    if (logo instanceof File && logo.size > 0) data.logoUrl = await savePhoto(logo, `brands/${user.sellerBrandId}`);
    const banner = fd.get("banner");
    if (banner instanceof File && banner.size > 0) data.bannerUrl = await savePhoto(banner, `brands/${user.sellerBrandId}`);
  } catch (err) {
    if (err instanceof UploadError) return fail(err.message);
    throw err;
  }
  const brand = await db().brand.update({ where: { id: user.sellerBrandId }, data });
  updateTag(TAGS.catalog);
  updateTag(TAGS.brand(brand.slug));
  revalidatePath("/seller/store");
  return ok("Saved");
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

interface ProductPayload {
  id?: string;
  name: string;
  description: string;
  clothingPrice: number; // naira
  deliveryCost: number; // naira
  type: string;
  styles: string[];
  material: string;
  care: string;
  active: boolean;
  variants: { size: string; colorName: string; colorHex: string; stock: number }[];
  keepImageIds: string[];
}

/** Create or update a product. FormData: `payload` (JSON) + `images` (new photos). */
export async function saveProductAction(fd: FormData): Promise<ActionResult & { productId?: string }> {
  const user = await currentSeller();
  if (!user) return fail("Only an approved brand can do this.");
  let p: ProductPayload;
  try {
    p = JSON.parse(String(fd.get("payload") ?? ""));
  } catch {
    return fail("Something went wrong. Reload and try again.");
  }
  const name = String(p.name ?? "").trim().slice(0, 100);
  const description = String(p.description ?? "").trim().slice(0, 3000);
  if (name.length < 2) return fail("Enter a product name.");
  if (description.length < 5) return fail("Add a description.");
  if (!(PRODUCT_TYPES as readonly string[]).includes(p.type)) return fail("Pick a product type.");
  const clothing = nairaToKobo(Number(p.clothingPrice));
  const delivery = nairaToKobo(Number(p.deliveryCost));
  if (!(clothing > 0) || clothing > nairaToKobo(5_000_000)) return fail("Enter a clothing price above ₦0.");
  if (!(delivery >= 0) || delivery > nairaToKobo(200_000)) return fail("Enter a delivery cost between ₦0 and ₦200,000.");

  const seen = new Set<string>();
  const variants = (p.variants ?? [])
    .map((v) => ({
      size: String(v.size ?? "").trim().slice(0, 20),
      colorName: String(v.colorName ?? "").trim().slice(0, 40),
      colorHex: /^#[0-9a-fA-F]{6}$/.test(v.colorHex) ? v.colorHex : "#888888",
      stock: Math.max(0, Math.min(100_000, Math.floor(Number(v.stock) || 0))),
    }))
    .filter((v) => v.size && v.colorName && !seen.has(`${v.colorName}|${v.size}`) && seen.add(`${v.colorName}|${v.size}`));
  if (!variants.length) return fail("Add at least one colour and size.");

  const files = fd.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
  const existing = p.id
    ? await db().product.findFirst({ where: { id: p.id, brandId: user.sellerBrandId, status: { not: "removed" } }, include: { images: true, variants: true } })
    : null;
  if (p.id && !existing) return fail("Product not found.");
  const kept = existing ? existing.images.filter((i) => (p.keepImageIds ?? []).includes(i.id)) : [];
  if (kept.length + files.length > MAX_IMAGES) return fail(`Up to ${MAX_IMAGES} photos per product.`);

  let urls: string[];
  try {
    urls = await Promise.all(files.map((f) => savePhoto(f, `products/${user.sellerBrandId}`)));
  } catch (err) {
    if (err instanceof UploadError) return fail(err.message);
    throw err;
  }

  const data = {
    name,
    description,
    type: p.type,
    styles: (p.styles ?? []).filter((s) => (STYLE_TAGS as readonly string[]).includes(s)),
    material: String(p.material ?? "").trim().slice(0, 200),
    careInstructions: String(p.care ?? "").trim().slice(0, 300),
    clothingPrice: clothing,
    deliveryCost: delivery,
    status: p.active ? "active" : "inactive",
    tone: variants[0].colorHex,
  };

  const productId = await db().$transaction(async (tx) => {
    let id = existing?.id;
    if (!existing) {
      const slug = await uniqueSlug(name, async (s) => Boolean(await tx.product.findUnique({ where: { slug: s } })));
      id = newId("prd");
      await tx.product.create({ data: { id, slug, brandId: user.sellerBrandId, ...data } });
    } else {
      await tx.product.update({ where: { id: existing.id }, data });
    }
    // Variants: update stock on matches, add new ones. Variants on past orders are kept (stock 0) rather than deleted.
    const current = existing?.variants ?? [];
    for (const v of variants) {
      const match = current.find((c) => c.size === v.size && c.colorName === v.colorName);
      if (match) await tx.productVariant.update({ where: { id: match.id }, data: { stock: v.stock, colorHex: v.colorHex } });
      else
        await tx.productVariant.create({
          data: { id: newId("var"), productId: id!, sku: `${id!.slice(4, 10)}-${v.colorName.slice(0, 3)}-${v.size}`.toUpperCase(), ...v },
        });
    }
    for (const c of current) {
      if (!variants.some((v) => v.size === c.size && v.colorName === c.colorName)) {
        await tx.productVariant.update({ where: { id: c.id }, data: { stock: 0 } });
      }
    }
    // Images: keep the chosen ones, then append new uploads, positions 0..4.
    if (existing) await tx.productImage.deleteMany({ where: { productId: id!, id: { notIn: kept.map((k) => k.id) } } });
    // Kept images move down in their current order, so each target position is already free.
    const keptInOrder = [...kept].sort((a, b) => a.position - b.position);
    const ordered = [...keptInOrder.map((k) => ({ id: k.id, url: k.url })), ...urls.map((url) => ({ id: null as string | null, url }))];
    for (const [position, img] of ordered.entries()) {
      if (img.id) await tx.productImage.update({ where: { id: img.id }, data: { position } });
      else await tx.productImage.create({ data: { id: newId("img"), productId: id!, url: img.url, alt: name, position } });
    }
    return id!;
  });

  const slug = (await db().product.findUniqueOrThrow({ where: { id: productId }, select: { slug: true } })).slug;
  updateTag(TAGS.catalog);
  updateTag(TAGS.product(slug));
  revalidatePath("/seller/products");
  return { ok: true, message: existing ? "Saved" : "Product created", productId };
}

// ---------------------------------------------------------------------------
// Photo posts (only brands post, D-048)
// ---------------------------------------------------------------------------

export async function createPostAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await currentSeller();
  if (!user) return fail("Only an approved brand can post.");
  const caption = text(fd, "caption", 500);
  const productId = text(fd, "productId", 40);
  const photo = fd.get("photo");
  if (!caption) return fail("Write a caption.");
  const product = await db().product.findFirst({ where: { id: productId, brandId: user.sellerBrandId, status: "active" } });
  if (!product) return fail("Pick one of your active products to link.");
  let imageUrl: string | null = null;
  try {
    if (photo instanceof File && photo.size > 0) imageUrl = await savePhoto(photo, `posts/${user.sellerBrandId}`);
    else return fail("Add a photo. Posts are photos only in version 1.");
  } catch (err) {
    if (err instanceof UploadError) return fail(err.message);
    throw err;
  }
  await db().brandPost.create({ data: { id: newId("pst"), brandId: user.sellerBrandId, productId, caption, imageUrl } });
  updateTag(TAGS.posts);
  revalidatePath("/seller/posts");
  return ok("Posted");
}

export async function deletePostAction(postId: string): Promise<ActionResult> {
  const user = await currentSeller();
  if (!user) return fail("Only an approved brand can do this.");
  const res = await db().brandPost.updateMany({ where: { id: postId, brandId: user.sellerBrandId, deletedAt: null }, data: { deletedAt: new Date() } });
  if (!res.count) return fail("Post not found.");
  updateTag(TAGS.posts);
  revalidatePath("/seller/posts");
  return ok("Deleted");
}

/** Brands can hide (and unhide) comments on their own posts and products. */
export async function setCommentHiddenAction(kind: "post" | "product", commentId: string, hidden: boolean): Promise<ActionResult> {
  const user = await currentSeller();
  if (!user) return fail("Only an approved brand can do this.");
  if (kind === "post") {
    const c = await db().postComment.findFirst({ where: { id: commentId, post: { brandId: user.sellerBrandId } } });
    if (!c) return fail("Comment not found.");
    if (Boolean(c.hiddenAt) === hidden) return ok();
    await db().$transaction([
      db().postComment.update({ where: { id: c.id }, data: { hiddenAt: hidden ? new Date() : null } }),
      db().brandPost.update({ where: { id: c.postId }, data: { commentCount: { increment: hidden ? -1 : 1 } } }),
    ]);
    updateTag(TAGS.posts);
    updateTag(TAGS.post(c.postId));
  } else {
    const c = await db().productComment.findFirst({ where: { id: commentId, product: { brandId: user.sellerBrandId } }, include: { product: { select: { slug: true } } } });
    if (!c) return fail("Comment not found.");
    if (Boolean(c.hiddenAt) === hidden) return ok();
    await db().$transaction([
      db().productComment.update({ where: { id: c.id }, data: { hiddenAt: hidden ? new Date() : null } }),
      db().product.update({ where: { id: c.productId }, data: { commentCount: { increment: hidden ? -1 : 1 } } }),
    ]);
    updateTag(TAGS.product(c.product.slug));
  }
  revalidatePath("/seller/posts");
  revalidatePath("/seller/community");
  return ok(hidden ? "Hidden" : "Shown");
}

/** Brands cannot hide reviews. They can reply once (editable) or report them. */
export async function replyToReviewAction(reviewId: string, reply: string): Promise<ActionResult> {
  const user = await currentSeller();
  if (!user) return fail("Only an approved brand can do this.");
  const review = await db().review.findFirst({ where: { id: reviewId, product: { brandId: user.sellerBrandId } }, include: { product: { select: { slug: true } } } });
  if (!review) return fail("Review not found.");
  const body = reply.trim().slice(0, 1000);
  await db().review.update({ where: { id: review.id }, data: { brandReply: body || null } });
  updateTag(TAGS.product(review.product.slug));
  revalidatePath("/seller/community");
  return ok("Reply saved");
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

export async function advanceOrderAction(sellerOrderId: string, to: SellerOrderStatus): Promise<ActionResult> {
  const user = await currentSeller();
  if (!user) return fail("Only an approved brand can do this.");
  const res = await advanceSellerOrder(user, sellerOrderId, to);
  if (!res.ok) return fail(res.error ?? "Couldn't update the order.");
  revalidatePath(`/seller/orders/${sellerOrderId}`);
  revalidatePath("/seller/orders");
  return ok("Updated. The buyer is notified in the app.");
}

// ---------------------------------------------------------------------------
// Referral links (brand-owned; discount ≤ platform max; limited by completed purchases)
// ---------------------------------------------------------------------------

export async function createReferralLinkAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const user = await currentSeller();
  if (!user) return fail("Only an approved brand can do this.");
  const settings = await getSettings();
  const percent = Number(fd.get("discountPercent"));
  const maxUses = Math.floor(Number(fd.get("maxUses")));
  const maxPercent = settings.maxReferralDiscount * 100;
  if (!(percent > 0) || percent > maxPercent) return fail(`Set a discount between 1% and ${maxPercent}%.`);
  if (!(maxUses >= 1) || maxUses > 10_000) return fail("Set how many buyers can use it (1 to 10,000).");
  if (fd.get("confirm") !== "on") return fail("Confirm you've seen what you keep per sale.");
  const productIds = fd.getAll("productIds").map(String);
  if (productIds.length) {
    const mine = await db().product.count({ where: { id: { in: productIds }, brandId: user.sellerBrandId } });
    if (mine !== productIds.length) return fail("Pick only your own products.");
  }
  const brand = await db().brand.findUniqueOrThrow({ where: { id: user.sellerBrandId } });
  const rawCode = text(fd, "code", 20).toUpperCase().replace(/[^A-Z0-9]/g, "");
  let code = rawCode || `${brand.slug.replace(/[^a-z0-9]/g, "").slice(0, 8).toUpperCase()}${Math.round(percent)}`;
  if (code.length < 4) return fail("Codes need at least 4 letters or numbers.");
  if (await db().referralLink.findUnique({ where: { code } })) {
    if (rawCode) return fail("That code is taken. Try another.");
    code = `${code}${Math.floor(Math.random() * 900 + 100)}`;
  }
  await db().referralLink.create({
    data: { id: newId("ref"), brandId: user.sellerBrandId, code, discountBps: rateToBps(percent / 100), productIds, maxUses },
  });
  await audit(user.id, "referral.create", "brand", user.sellerBrandId, { code, percent, maxUses });
  revalidatePath("/seller/referrals");
  return ok(`Link created: ${code}`);
}

export async function setReferralActiveAction(linkId: string, active: boolean): Promise<ActionResult> {
  const user = await currentSeller();
  if (!user) return fail("Only an approved brand can do this.");
  const res = await db().referralLink.updateMany({ where: { id: linkId, brandId: user.sellerBrandId }, data: { active } });
  if (!res.count) return fail("Link not found.");
  revalidatePath("/seller/referrals");
  return ok(active ? "Turned on" : "Turned off");
}
