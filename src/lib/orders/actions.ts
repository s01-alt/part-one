"use server";

import { cookies } from "next/headers";
import { revalidatePath, updateTag } from "next/cache";
import { db } from "@/lib/db/client";
import { getCurrentUser, requireUser } from "@/lib/auth/session";
import { newId } from "@/lib/ids";
import { TAGS } from "@/lib/data/tags";
import { fail, ok, type ActionResult } from "@/lib/actions-result";
import { notifyBrand } from "@/lib/server/audit";
import { REFERRAL_COOKIE } from "@/lib/orders/constants";
import { cancelByBuyer, confirmReceipt, createCheckout, type CheckoutInput, type CheckoutResult } from "@/lib/orders/service";


/** POST /v1/checkout — re-prices on the server and returns the payment page URL. */
export async function checkoutAction(input: CheckoutInput): Promise<CheckoutResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sign in to check out." };
  const referralCode = input.referralCode ?? (await cookies()).get(REFERRAL_COOKIE)?.value ?? null;
  const result = await createCheckout(user, { ...input, referralCode });
  if (result.ok) updateTag(TAGS.catalog); // stock changed
  return result;
}

/** Buyer confirms a delivered seller order arrived. Releases the brand's money (D-023). */
export async function confirmReceiptAction(formData: FormData) {
  const sellerOrderId = String(formData.get("sellerOrderId") ?? "");
  const orderId = String(formData.get("orderId") ?? "");
  const user = await requireUser(`/account/orders/${orderId}`);
  await confirmReceipt(user, sellerOrderId);
  revalidatePath(`/account/orders/${orderId}`);
}

export async function cancelSellerOrderAction(orderId: string, sellerOrderId: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return fail("Sign in first.");
  const res = await cancelByBuyer(user, sellerOrderId);
  if (!res.ok) return fail(res.error ?? "Couldn't cancel.");
  updateTag(TAGS.catalog);
  revalidatePath(`/account/orders/${orderId}`);
  return ok("Cancelled. Part One will refund you to your original payment method.");
}

/** Only buyers whose order was delivered can review, once per order line. */
export async function createReviewAction(orderId: string, orderLineId: string, rating: number, body: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return fail("Sign in first.");
  const text = body.trim().slice(0, 2000);
  const stars = Math.round(Number(rating));
  if (stars < 1 || stars > 5) return fail("Pick a rating from 1 to 5.");
  if (text.length < 3) return fail("Write a few words about the item.");

  const line = await db().orderLine.findFirst({
    where: { id: orderLineId, sellerOrder: { orderId, status: "delivered", order: { customerId: user.id } } },
    include: { sellerOrder: { select: { brandId: true } } },
  });
  if (!line) return fail("You can review an item once it has been delivered to you.");
  if (await db().review.findUnique({ where: { orderLineId } })) return fail("You already reviewed this item.");

  const product = await db().$transaction(async (tx) => {
    await tx.review.create({
      data: { id: newId("rev"), productId: line.productId, userId: user.id, orderLineId, authorName: user.name, rating: stars, body: text, variantLabel: line.variantLabel },
    });
    const p = await tx.review.aggregate({ where: { productId: line.productId, removedAt: null }, _avg: { rating: true }, _count: true });
    const prod = await tx.product.update({
      where: { id: line.productId },
      data: { ratingAvg: Math.round((p._avg.rating ?? 0) * 10) / 10, ratingCount: p._count },
    });
    const b = await tx.review.aggregate({ where: { product: { brandId: line.sellerOrder.brandId }, removedAt: null }, _avg: { rating: true }, _count: true });
    const brand = await tx.brand.update({
      where: { id: line.sellerOrder.brandId },
      data: { ratingAvg: Math.round((b._avg.rating ?? 0) * 10) / 10, ratingCount: b._count },
    });
    await notifyBrand(line.sellerOrder.brandId, { type: "moderation", title: `New ${stars}★ review`, body: `${user.name} reviewed ${line.productName}.`, href: "/seller/community" }, tx);
    return { slug: prod.slug, brandSlug: brand.slug };
  });
  updateTag(TAGS.product(product.slug));
  updateTag(TAGS.brand(product.brandSlug));
  updateTag(TAGS.catalog);
  revalidatePath(`/account/orders/${orderId}`);
  return ok("Thanks — your review is posted.");
}
