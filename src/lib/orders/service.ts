/**
 * Orders and money (docs/version-1-updates.md → Delivery, Money, Payments).
 *
 *  - Checkout re-prices everything on the server, checks the brand delivers to
 *    the checkout address, reserves stock, and creates one seller order per brand.
 *  - An order is marked paid ONLY by markOrderPaid(), called from a verified
 *    webhook or an admin's manual confirmation, never from the browser redirect.
 *  - The brand's money is "pending" until the buyer confirms receipt, then
 *    "available" (D-023). Payouts are manual (D-024).
 */
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db/client";
import { newId } from "@/lib/ids";
import { percentDiscount, priceSellerOrder } from "@/lib/money";
import { formatNaira } from "@/lib/format";
import { paymentProvider } from "@/lib/payments";
import { audit, notify, notifyBrand, notifyFounders } from "@/lib/server/audit";
import { getSettings, rateToBps } from "@/lib/server/settings";
import { LAGOS_AREAS, type LagosArea, type SellerOrderStatus, type User } from "@/lib/types";
import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;

export const PENDING_PAYMENT_TTL_MS = 60 * 60 * 1000;
export const MAX_QUANTITY = 20;

export class OrderError extends Error {}

// ---------------------------------------------------------------------------
// Phone numbers (asked for at the first order)
// ---------------------------------------------------------------------------

/** Normalises a Nigerian mobile number to +234XXXXXXXXXX, or null if it isn't one. */
export function normaliseNigerianPhone(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, "");
  let national: string | null = null;
  if (/^\+234\d{10}$/.test(digits)) national = digits.slice(4);
  else if (/^234\d{10}$/.test(digits)) national = digits.slice(3);
  else if (/^0\d{10}$/.test(digits)) national = digits.slice(1);
  if (!national || !/^[789]\d{9}$/.test(national)) return null;
  return `+234${national}`;
}

/** Saves the phone and, if it isn't verified yet, returns its WhatsApp check code (reusing a pending one). */
export async function ensurePhoneCheck(userId: string, phone: string): Promise<{ code: string | null }> {
  const user = await db().user.findUniqueOrThrow({ where: { id: userId } });
  if (user.phone === phone && user.phoneVerifiedAt) return { code: null };
  if (user.phone !== phone) {
    await db().user.update({ where: { id: userId }, data: { phone, phoneVerifiedAt: null } });
  }
  const open = await db().phoneVerification.findFirst({ where: { userId, phone, status: "pending" } });
  if (open) return { code: open.code };
  const code = `P1-${String(Math.floor(100000 + Math.random() * 900000))}`;
  await db().phoneVerification.create({ data: { id: newId("phv"), userId, phone, code } });
  return { code };
}

// ---------------------------------------------------------------------------
// Checkout
// ---------------------------------------------------------------------------

export interface CheckoutInput {
  lines: { variantId: string; quantity: number }[];
  address: { fullName: string; phone: string; line1: string; line2?: string; area: string; city: string };
  referralCode?: string | null;
}

export type CheckoutResult =
  | { ok: true; orderId: string; reference: string; authorizationUrl: string }
  | { ok: false; error: string; blockedBrands?: string[]; phoneCode?: string };

interface ReferralTerms {
  id: string;
  brandId: string;
  discountBps: number;
  productIds: string[];
}

/** An active referral link with uses left, capped at the platform maximum. */
export async function loadReferral(code: string | null | undefined): Promise<(ReferralTerms & { code: string; brandName: string }) | null> {
  const clean = String(code ?? "").trim().toUpperCase().slice(0, 40);
  if (!clean) return null;
  const link = await db().referralLink.findUnique({ where: { code: clean }, include: { brand: { select: { name: true, status: true } } } });
  if (!link || !link.active || link.usedCount >= link.maxUses || link.brand.status !== "approved") return null;
  const settings = await getSettings();
  return {
    id: link.id,
    code: link.code,
    brandId: link.brandId,
    brandName: link.brand.name,
    discountBps: Math.min(link.discountBps, rateToBps(settings.maxReferralDiscount)),
    productIds: link.productIds,
  };
}

export async function createCheckout(user: User, input: CheckoutInput): Promise<CheckoutResult> {
  await releaseExpiredOrders();

  const a = input.address;
  const fullName = String(a.fullName ?? "").trim().slice(0, 100);
  const line1 = String(a.line1 ?? "").trim().slice(0, 200);
  const line2 = String(a.line2 ?? "").trim().slice(0, 200);
  const city = String(a.city ?? "").trim().slice(0, 100);
  const area = String(a.area ?? "") as LagosArea;
  const phone = normaliseNigerianPhone(String(a.phone ?? ""));
  if (fullName.length < 2 || line1.length < 3 || city.length < 2) return { ok: false, error: "Fill in your name and full delivery address." };
  if (!(LAGOS_AREAS as readonly string[]).includes(area)) return { ok: false, error: "We deliver in Lagos only. Choose your area." };
  if (!phone) return { ok: false, error: "Enter a Nigerian mobile number, e.g. 0803 000 0000." };
  // Buyers verify their phone once on WhatsApp before their first payment (D-057, changed 2027-01-02).
  const { code: phoneCode } = await ensurePhoneCheck(user.id, phone);
  if (phoneCode) return { ok: false, error: "Verify your phone number on WhatsApp before you pay.", phoneCode };

  const wanted = new Map<string, number>();
  for (const l of input.lines ?? []) {
    const q = Math.floor(Number(l.quantity));
    if (!l.variantId || !Number.isFinite(q) || q < 1) continue;
    wanted.set(l.variantId, Math.min(MAX_QUANTITY, (wanted.get(l.variantId) ?? 0) + q));
  }
  if (!wanted.size) return { ok: false, error: "Your cart is empty." };

  const variants = await db().productVariant.findMany({
    where: { id: { in: [...wanted.keys()] } },
    include: { product: { include: { brand: true } } },
  });
  if (variants.length !== wanted.size) return { ok: false, error: "Some items in your cart are no longer available. Remove them and try again." };

  for (const v of variants) {
    if (v.product.status !== "active" || v.product.brand.status !== "approved") {
      return { ok: false, error: `${v.product.name} is no longer for sale. Remove it from your cart.` };
    }
    if (v.stock < wanted.get(v.id)!) {
      return { ok: false, error: `Only ${v.stock} left of ${v.product.name} (${v.colorName} / ${v.size}). Update your cart.` };
    }
  }

  // The checkout address is what counts: block brands that don't deliver there.
  const blocked = [...new Set(variants.filter((v) => !v.product.brand.deliveryAreas.includes(area)).map((v) => v.product.brand.name))];
  if (blocked.length) {
    return { ok: false, error: `${blocked.join(", ")} ${blocked.length === 1 ? "doesn't" : "don't"} deliver to ${area}.`, blockedBrands: blocked };
  }

  const settings = await getSettings();
  const referral = await loadReferral(input.referralCode);
  const rates = { commissionRate: settings.defaultCommissionRate, vatRate: settings.vatRate };

  const byBrand = new Map<string, typeof variants>();
  for (const v of variants) byBrand.set(v.product.brandId, [...(byBrand.get(v.product.brandId) ?? []), v]);

  const groups = [...byBrand.values()].map((vs, i) => {
    const brand = vs[0].product.brand;
    const lines = vs.map((v) => {
      const clothingPrice = v.price ?? v.product.clothingPrice;
      return { v, clothingPrice, deliveryCost: v.product.deliveryCost, quantity: wanted.get(v.id)! };
    });
    let discount = 0;
    let referralLinkId: string | null = null;
    // A referral discount applies only to that brand's eligible items (the brand opted in by creating the link).
    if (referral && referral.brandId === brand.id) {
      const eligible = lines.filter((l) => !referral.productIds.length || referral.productIds.includes(l.v.productId));
      const eligibleListed = eligible.reduce((n, l) => n + (l.clothingPrice + l.deliveryCost) * l.quantity, 0);
      if (eligibleListed > 0) {
        discount = percentDiscount(eligibleListed, referral.discountBps / 100);
        referralLinkId = referral.id;
      }
    }
    const money = priceSellerOrder(lines, rates, discount);
    return { brand, lines, money, referralLinkId, suffix: String.fromCharCode(65 + i) };
  });

  const buyerPays = groups.reduce((n, g) => n + g.money.buyerPays, 0);
  const vat = groups.reduce((n, g) => n + g.money.vat, 0);
  const total = groups.reduce((n, g) => n + g.money.total, 0);
  if (total <= 0) return { ok: false, error: "Order total must be more than ₦0." };

  const provider = paymentProvider();
  let created: { orderId: string; number: number; reference: string };
  try {
    created = await db().$transaction(async (tx) => {
      // Reserve stock; the CHECK (stock >= 0) and this condition stop overselling.
      for (const [variantId, qty] of wanted) {
        const res = await tx.productVariant.updateMany({ where: { id: variantId, stock: { gte: qty } }, data: { stock: { decrement: qty } } });
        if (res.count === 0) throw new OrderError("An item just sold out. Update your cart and try again.");
      }
      const order = await tx.order.create({
        data: {
          id: newId("ord"),
          customerId: user.id,
          shippingAddress: { fullName, phone, line1, ...(line2 ? { line2 } : {}), area, city, state: "Lagos" },
          buyerPays,
          vat,
          total,
          vatRateBps: rateToBps(settings.vatRate),
        },
      });
      for (const g of groups) {
        await tx.sellerOrder.create({
          data: {
            id: newId("so"),
            orderId: order.id,
            brandId: g.brand.id,
            suffix: g.suffix,
            brandName: g.brand.name,
            listedSubtotal: g.money.listedSubtotal,
            deliveryIncluded: g.money.deliveryIncluded,
            discount: g.money.discount,
            buyerPays: g.money.buyerPays,
            vat: g.money.vat,
            total: g.money.total,
            commissionRateBps: rateToBps(g.money.commissionRate),
            commission: g.money.commission,
            brandGets: g.money.brandGets,
            referralLinkId: g.referralLinkId,
            lines: {
              create: g.lines.map((l) => ({
                id: newId("oln"),
                productId: l.v.productId,
                variantId: l.v.id,
                productSlug: l.v.product.slug,
                productName: l.v.product.name,
                productType: l.v.product.type,
                tone: l.v.colorHex,
                variantLabel: `${l.v.colorName} / ${l.v.size}`,
                unitPrice: l.clothingPrice + l.deliveryCost,
                clothingPrice: l.clothingPrice,
                deliveryCost: l.deliveryCost,
                quantity: l.quantity,
              })),
            },
            events: { create: { id: newId("evt"), status: "pending_payment", actorType: "customer", actorId: user.id } },
          },
        });
      }
      const reference = `P1-${order.number}-${randomBytes(4).toString("hex")}`;
      await tx.payment.create({ data: { id: newId("pay"), orderId: order.id, provider: provider.name, reference, amount: total } });
      return { orderId: order.id, number: order.number, reference };
    });
  } catch (err) {
    if (err instanceof OrderError) return { ok: false, error: err.message };
    throw err;
  }

  try {
    const { authorizationUrl } = await provider.initialize({
      reference: created.reference,
      amount: total,
      email: user.email,
      callbackUrl: new URL(`/checkout/confirmation?order=${created.orderId}`, process.env.APP_URL || "http://localhost:3000").toString(),
      metadata: { orderId: created.orderId, orderNumber: String(created.number) },
    });
    return { ok: true, orderId: created.orderId, reference: created.reference, authorizationUrl };
  } catch (err) {
    console.error("[checkout] payment initialize failed:", err);
    await failPayment(created.reference, "Payment could not start");
    return { ok: false, error: "We couldn't start the payment. Nothing was charged. Please try again." };
  }
}

// ---------------------------------------------------------------------------
// Payment results
// ---------------------------------------------------------------------------

async function restoreStock(tx: Tx, sellerOrderIds: string[]) {
  const lines = await tx.orderLine.findMany({ where: { sellerOrderId: { in: sellerOrderIds } } });
  for (const l of lines) {
    await tx.productVariant.updateMany({ where: { id: l.variantId }, data: { stock: { increment: l.quantity } } });
  }
}

/** Marks an unpaid order failed and gives its stock back. Safe to call twice. */
export async function failPayment(reference: string, note: string) {
  await db().$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({ where: { reference }, include: { order: { include: { sellerOrders: true } } } });
    if (!payment || payment.status !== "initialized") return;
    await tx.payment.update({ where: { id: payment.id }, data: { status: "failed" } });
    await tx.order.update({ where: { id: payment.orderId }, data: { paymentStatus: "failed" } });
    const pending = payment.order.sellerOrders.filter((so) => so.status === "pending_payment");
    for (const so of pending) {
      await tx.sellerOrder.update({ where: { id: so.id }, data: { status: "cancelled" } });
      await tx.orderStatusEvent.create({ data: { id: newId("evt"), sellerOrderId: so.id, status: "cancelled", note, actorType: "system" } });
    }
    await restoreStock(tx, pending.map((so) => so.id));
  });
}

/** Releases stock held by checkouts that were never paid. */
export async function releaseExpiredOrders() {
  const stale = await db().payment.findMany({
    where: { status: "initialized", createdAt: { lt: new Date(Date.now() - PENDING_PAYMENT_TTL_MS) } },
    select: { reference: true },
    take: 50,
  });
  for (const p of stale) await failPayment(p.reference, "Payment not completed in time");
}

export type MarkPaidResult = { ok: true; alreadyPaid: boolean; orderId: string } | { ok: false; error: string };

/**
 * The only way an order becomes paid. `source` is "webhook" (signature already
 * verified) or "admin" (manual confirmation, with actorId). Idempotent.
 */
export async function markOrderPaid(
  reference: string,
  opts: { source: "webhook" | "admin"; provider?: string; amount?: number; currency?: string; actorId?: string; raw?: unknown },
): Promise<MarkPaidResult> {
  const result = await db().$transaction(async (tx): Promise<MarkPaidResult> => {
    const payment = await tx.payment.findUnique({
      where: { reference },
      include: { order: { include: { sellerOrders: { include: { lines: true } } } } },
    });
    if (!payment) return { ok: false, error: `No payment with reference ${reference}` };
    // A webhook may only confirm payments started with the same provider.
    if (opts.source === "webhook" && opts.provider && opts.provider !== payment.provider) {
      return { ok: false, error: `Payment ${reference} belongs to ${payment.provider}, not ${opts.provider}` };
    }
    if (payment.status === "success") return { ok: true, alreadyPaid: true, orderId: payment.orderId };
    if (opts.amount != null && opts.amount !== payment.amount) {
      return { ok: false, error: `Amount mismatch: expected ${payment.amount}, got ${opts.amount}` };
    }
    if (opts.currency && opts.currency !== "NGN") return { ok: false, error: `Unexpected currency ${opts.currency}` };

    // Payment arrived after the checkout expired: take the stock again, or flag it for a refund.
    if (payment.status === "failed") {
      for (const so of payment.order.sellerOrders) {
        for (const l of so.lines) {
          const res = await tx.productVariant.updateMany({ where: { id: l.variantId, stock: { gte: l.quantity } }, data: { stock: { decrement: l.quantity } } });
          if (res.count === 0) {
            await notifyFounders({ type: "moderation", title: `Refund needed: order ${payment.order.number}`, body: `Payment ${reference} arrived after the checkout expired and ${l.productName} sold out.`, href: `/admin/orders/${payment.orderId}` }, tx);
          }
        }
      }
    }

    const now = new Date();
    await tx.payment.update({
      where: { id: payment.id },
      data: { status: "success", paidAt: now, confirmedBy: opts.source === "admin" ? `admin:${opts.actorId}` : "webhook", raw: (opts.raw ?? undefined) as Prisma.InputJsonValue | undefined },
    });
    await tx.order.update({ where: { id: payment.orderId }, data: { paymentStatus: "success", paidAt: now } });

    const referralIds = new Set<string>();
    for (const so of payment.order.sellerOrders) {
      if (so.status !== "pending_payment" && so.status !== "cancelled") continue;
      await tx.sellerOrder.update({ where: { id: so.id }, data: { status: "paid" } });
      await tx.orderStatusEvent.create({
        data: { id: newId("evt"), sellerOrderId: so.id, status: "paid", note: opts.source === "admin" ? "Payment confirmed by an admin" : null, actorType: opts.source === "admin" ? "admin" : "system", actorId: opts.actorId ?? null },
      });
      const label = `${payment.order.number}-${so.suffix}`;
      await tx.ledgerEntry.createMany({
        data: [
          { id: newId("led"), brandId: so.brandId, sellerOrderId: so.id, type: "sale", amount: so.buyerPays, state: "pending", description: `Sale ${label} (incl. ${formatNaira(so.deliveryIncluded)} delivery${so.discount ? `, after ${formatNaira(so.discount)} referral discount` : ""})` },
          { id: newId("led"), brandId: so.brandId, sellerOrderId: so.id, type: "commission", amount: -so.commission, state: "pending", description: `Commission ${so.commissionRateBps / 100}% of what the buyer paid` },
        ],
      });
      if (so.referralLinkId) referralIds.add(so.referralLinkId);
      const items = so.lines.reduce((n, l) => n + l.quantity, 0);
      await notifyBrand(so.brandId, { type: "new_order", title: `New order ${label}`, body: `${items} ${items === 1 ? "item" : "items"} · ${formatNaira(so.buyerPays)}`, href: `/seller/orders/${so.id}` }, tx);
    }
    // Referral limits count completed purchases, not clicks.
    for (const id of referralIds) await tx.referralLink.update({ where: { id }, data: { usedCount: { increment: 1 } } });

    await notify(payment.order.customerId, { type: "order_paid", title: "Payment received", body: `We received ${formatNaira(payment.amount)} for order ${payment.order.number}.`, href: `/account/orders/${payment.orderId}` }, tx);
    if (opts.source === "admin") await audit(opts.actorId ?? null, "payment.confirm_manual", "payment", payment.id, { reference }, tx);
    return { ok: true, alreadyPaid: false, orderId: payment.orderId };
  });
  return result;
}

// ---------------------------------------------------------------------------
// Status changes
// ---------------------------------------------------------------------------

/** Transitions a brand may make. Brands cannot cancel; "returned" flags a refund for Part One. */
export const SELLER_TRANSITIONS: Partial<Record<SellerOrderStatus, SellerOrderStatus[]>> = {
  paid: ["processing"],
  processing: ["shipped"],
  shipped: ["delivered"],
  delivered: ["returned"],
};

export async function advanceSellerOrder(user: User, sellerOrderId: string, to: SellerOrderStatus): Promise<{ ok: boolean; error?: string }> {
  if (!user.sellerBrandId) return { ok: false, error: "Not a seller" };
  return db().$transaction(async (tx) => {
    const so = await tx.sellerOrder.findFirst({ where: { id: sellerOrderId, brandId: user.sellerBrandId! }, include: { order: true } });
    if (!so) return { ok: false, error: "Order not found" };
    const allowed = SELLER_TRANSITIONS[so.status as SellerOrderStatus] ?? [];
    if (!allowed.includes(to)) return { ok: false, error: `Can't move an order from ${so.status} to ${to}` };
    const moved = await tx.sellerOrder.updateMany({ where: { id: so.id, status: so.status }, data: { status: to, ...(to === "delivered" ? { deliveredAt: new Date() } : {}) } });
    if (moved.count === 0) return { ok: false, error: "The order changed. Reload and try again." };
    await tx.orderStatusEvent.create({ data: { id: newId("evt"), sellerOrderId: so.id, status: to, actorType: "seller", actorId: user.id } });
    const label = `${so.order.number}-${so.suffix}`;
    const text: Record<string, string> = {
      processing: `${so.brandName} is preparing your order.`,
      shipped: `${so.brandName} sent your order out for delivery.`,
      delivered: `${so.brandName} marked your order delivered. Confirm when it arrives so the brand gets paid.`,
      returned: `${so.brandName} recorded a return. Part One will handle your refund.`,
    };
    await notify(so.order.customerId, { type: "order_status", title: `Order ${label}: ${to}`, body: text[to] ?? to, href: `/account/orders/${so.orderId}` }, tx);
    if (to === "returned") {
      await notifyFounders({ type: "refund", title: `Refund due: ${label}`, body: `${so.brandName} recorded a return.`, href: `/admin/orders/${so.orderId}` }, tx);
    }
    return { ok: true };
  });
}

/** The buyer confirms a delivered seller order arrived. Releases the brand's money (D-023). */
export async function confirmReceipt(user: User, sellerOrderId: string): Promise<boolean> {
  return db().$transaction(async (tx) => {
    const so = await tx.sellerOrder.findFirst({ where: { id: sellerOrderId, order: { customerId: user.id } }, include: { order: true } });
    if (!so || so.status !== "delivered" || so.receivedAt) return false;
    const res = await tx.sellerOrder.updateMany({ where: { id: so.id, receivedAt: null, status: "delivered" }, data: { receivedAt: new Date() } });
    if (res.count === 0) return false;
    await tx.ledgerEntry.updateMany({ where: { sellerOrderId: so.id, state: "pending" }, data: { state: "available" } });
    await tx.orderStatusEvent.create({ data: { id: newId("evt"), sellerOrderId: so.id, status: "delivered", note: "Buyer confirmed receipt", actorType: "customer", actorId: user.id } });
    await notifyBrand(so.brandId, { type: "payout", title: `Receipt confirmed: ${so.order.number}-${so.suffix}`, body: `${formatNaira(so.brandGets)} moved to your available balance.`, href: `/seller/payouts` }, tx);
    return true;
  });
}

async function reverseLedger(tx: Tx, sellerOrderId: string, reason: string) {
  const entries = await tx.ledgerEntry.findMany({ where: { sellerOrderId, type: { in: ["sale", "commission"] }, state: { in: ["pending", "available"] } } });
  if (!entries.length) return;
  await tx.ledgerEntry.updateMany({ where: { id: { in: entries.map((e) => e.id) } }, data: { state: "settled" } });
  const net = entries.reduce((n, e) => n + e.amount, 0);
  await tx.ledgerEntry.create({
    data: { id: newId("led"), brandId: entries[0].brandId, sellerOrderId, type: "refund", amount: -net, state: "settled", description: reason },
  });
}

/** The buyer cancels before shipping. Stock comes back; a refund is flagged for an admin (payments are manual in v1). */
export async function cancelByBuyer(user: User, sellerOrderId: string): Promise<{ ok: boolean; error?: string }> {
  return db().$transaction(async (tx) => {
    const so = await tx.sellerOrder.findFirst({ where: { id: sellerOrderId, order: { customerId: user.id } }, include: { order: true } });
    if (!so) return { ok: false, error: "Order not found" };
    if (so.status !== "paid" && so.status !== "processing") return { ok: false, error: "This order has shipped and can't be cancelled." };
    const moved = await tx.sellerOrder.updateMany({ where: { id: so.id, status: so.status }, data: { status: "cancelled" } });
    if (moved.count === 0) return { ok: false, error: "The order changed. Reload and try again." };
    await tx.orderStatusEvent.create({ data: { id: newId("evt"), sellerOrderId: so.id, status: "cancelled", note: "Cancelled by customer", actorType: "customer", actorId: user.id } });
    await restoreStock(tx, [so.id]);
    await reverseLedger(tx, so.id, `Cancelled by customer before shipping`);
    const label = `${so.order.number}-${so.suffix}`;
    await notifyBrand(so.brandId, { type: "order_status", title: `Order ${label} cancelled`, body: "The buyer cancelled before shipping. Don't send it.", href: `/seller/orders/${so.id}` }, tx);
    await notifyFounders({ type: "refund", title: `Refund due: ${label}`, body: `Buyer cancelled. Refund ${formatNaira(so.total)}.`, href: `/admin/orders/${so.orderId}` }, tx);
    return { ok: true };
  });
}

/** An admin records that a seller order was refunded (refund sent by hand until payments are live). */
export async function adminRefund(actor: User, sellerOrderId: string): Promise<{ ok: boolean; error?: string }> {
  return db().$transaction(async (tx) => {
    const so = await tx.sellerOrder.findUnique({ where: { id: sellerOrderId }, include: { order: { include: { sellerOrders: true } } } });
    if (!so) return { ok: false, error: "Order not found" };
    if (so.status === "refunded" || so.status === "pending_payment") return { ok: false, error: `Can't refund an order that is ${so.status}` };
    const wasActive = !["cancelled", "returned"].includes(so.status);
    await tx.sellerOrder.update({ where: { id: so.id }, data: { status: "refunded" } });
    await tx.orderStatusEvent.create({ data: { id: newId("evt"), sellerOrderId: so.id, status: "refunded", note: "Refund recorded by an admin", actorType: "admin", actorId: actor.id } });
    if (wasActive) await restoreStock(tx, [so.id]);
    await reverseLedger(tx, so.id, "Refund to customer (final refund rules open: D-018, D-019)");
    const statuses = so.order.sellerOrders.map((x) => (x.id === so.id ? "refunded" : x.status));
    const allRefunded = statuses.every((s) => s === "refunded" || s === "cancelled");
    await tx.order.update({ where: { id: so.orderId }, data: { paymentStatus: allRefunded ? "refunded" : "partially_refunded" } });
    await notify(so.order.customerId, { type: "refund", title: `Refund for ${so.order.number}-${so.suffix}`, body: `${formatNaira(so.total)} is on its way back to you.`, href: `/account/orders/${so.orderId}` }, tx);
    await audit(actor.id, "order.refund", "seller_order", so.id, { amount: so.total }, tx);
    return { ok: true };
  });
}
