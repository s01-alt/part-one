"use server";

/**
 * Social actions (docs/version-1-updates.md → Feed and social).
 * Users can like, comment, share, save, follow and repost. They cannot post.
 * Counters are kept on the row in the same transaction as the change.
 */
import { updateTag } from "next/cache";
import { db } from "@/lib/db/client";
import { getCurrentUser } from "@/lib/auth/session";
import { newId } from "@/lib/ids";
import { TAGS } from "@/lib/data/tags";
import { fail, ok, type ActionResult } from "@/lib/actions-result";
import { notifyBrand } from "@/lib/server/audit";

export type ToggleResult = { ok: true; on: boolean; count: number } | { ok: false; error: string; signIn?: boolean };

const signIn = { ok: false as const, error: "Sign in first.", signIn: true };

export async function toggleProductAction(kind: "like" | "save" | "repost", productId: string): Promise<ToggleResult> {
  const user = await getCurrentUser();
  if (!user) return signIn;
  const product = await db().product.findUnique({ where: { id: productId }, select: { id: true, slug: true } });
  if (!product) return { ok: false, error: "Product not found" };

  const result = await db().$transaction(async (tx) => {
    const key = { userId_productId: { userId: user.id, productId } };
    if (kind === "like") {
      const had = await tx.productLike.findUnique({ where: key });
      if (had) await tx.productLike.delete({ where: key });
      else await tx.productLike.create({ data: { userId: user.id, productId } });
      const p = await tx.product.update({ where: { id: productId }, data: { likeCount: { increment: had ? -1 : 1 } } });
      return { on: !had, count: p.likeCount };
    }
    if (kind === "save") {
      const had = await tx.productSave.findUnique({ where: key });
      if (had) await tx.productSave.delete({ where: key });
      else await tx.productSave.create({ data: { userId: user.id, productId } });
      const p = await tx.product.update({ where: { id: productId }, data: { saveCount: { increment: had ? -1 : 1 } } });
      return { on: !had, count: p.saveCount };
    }
    const had = await tx.repost.findUnique({ where: key });
    if (had) await tx.repost.delete({ where: { id: had.id } });
    else await tx.repost.create({ data: { id: newId("rp"), userId: user.id, authorName: user.name, productId } });
    const p = await tx.product.update({ where: { id: productId }, data: { repostCount: { increment: had ? -1 : 1 } } });
    return { on: !had, count: p.repostCount };
  });
  updateTag(TAGS.product(product.slug));
  return { ok: true, ...result };
}

/** Counts a share (the share sheet itself runs in the browser). Works signed out. */
export async function shareProductAction(productId: string): Promise<void> {
  const p = await db().product.update({ where: { id: productId }, data: { shareCount: { increment: 1 } } }).catch(() => null);
  if (p) updateTag(TAGS.product(p.slug));
}

export async function toggleFollowAction(brandId: string): Promise<ToggleResult> {
  const user = await getCurrentUser();
  if (!user) return signIn;
  const brand = await db().brand.findUnique({ where: { id: brandId }, select: { slug: true, status: true } });
  if (!brand || brand.status !== "approved") return { ok: false, error: "Brand not found" };
  const result = await db().$transaction(async (tx) => {
    const key = { userId_brandId: { userId: user.id, brandId } };
    const had = await tx.follow.findUnique({ where: key });
    if (had) await tx.follow.delete({ where: key });
    else await tx.follow.create({ data: { userId: user.id, brandId } });
    const b = await tx.brand.update({ where: { id: brandId }, data: { followerCount: { increment: had ? -1 : 1 } } });
    return { on: !had, count: b.followerCount };
  });
  updateTag(TAGS.brand(brand.slug));
  return { ok: true, ...result };
}

export async function togglePostLikeAction(postId: string): Promise<ToggleResult> {
  const user = await getCurrentUser();
  if (!user) return signIn;
  const post = await db().brandPost.findFirst({ where: { id: postId, deletedAt: null } });
  if (!post) return { ok: false, error: "Post not found" };
  const result = await db().$transaction(async (tx) => {
    const key = { userId_postId: { userId: user.id, postId } };
    const had = await tx.postLike.findUnique({ where: key });
    if (had) await tx.postLike.delete({ where: key });
    else await tx.postLike.create({ data: { userId: user.id, postId } });
    const p = await tx.brandPost.update({ where: { id: postId }, data: { likeCount: { increment: had ? -1 : 1 } } });
    return { on: !had, count: p.likeCount };
  });
  updateTag(TAGS.posts);
  return { ok: true, ...result };
}

function cleanBody(body: string): string {
  return String(body ?? "").trim().replace(/\s+\n/g, "\n").slice(0, 1000);
}

export async function commentOnProductAction(productId: string, body: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return fail("Sign in first.");
  const text = cleanBody(body);
  if (!text) return fail("Write a comment first.");
  const product = await db().product.findUnique({ where: { id: productId }, select: { slug: true, name: true, brandId: true } });
  if (!product) return fail("Product not found");
  await db().$transaction(async (tx) => {
    await tx.productComment.create({ data: { id: newId("com"), productId, userId: user.id, authorName: user.name, body: text } });
    await tx.product.update({ where: { id: productId }, data: { commentCount: { increment: 1 } } });
  });
  updateTag(TAGS.product(product.slug));
  return ok();
}

export async function commentOnPostAction(postId: string, body: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return fail("Sign in first.");
  const text = cleanBody(body);
  if (!text) return fail("Write a comment first.");
  const post = await db().brandPost.findFirst({ where: { id: postId, deletedAt: null } });
  if (!post) return fail("Post not found");
  await db().$transaction(async (tx) => {
    await tx.postComment.create({ data: { id: newId("pcm"), postId, userId: user.id, body: text } });
    await tx.brandPost.update({ where: { id: postId }, data: { commentCount: { increment: 1 } } });
    await notifyBrand(post.brandId, { type: "moderation", title: "New comment on your post", body: `${user.name}: ${text.slice(0, 80)}`, href: "/seller/posts" }, tx);
  });
  updateTag(TAGS.posts);
  updateTag(TAGS.post(postId));
  return ok();
}

const REASONS = ["counterfeit", "offensive", "spam", "misleading", "other"];

/**
 * Report a product, review, comment or brand. When the reporter runs a brand,
 * the report is marked as coming from that brand (brands report fakes).
 */
export async function reportAction(targetType: "product" | "review" | "comment" | "post_comment" | "brand", targetId: string, reason: string, details: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return fail("Sign in first.");
  if (!REASONS.includes(reason)) return fail("Pick a reason.");
  let label = "";
  if (targetType === "product") label = (await db().product.findUnique({ where: { id: targetId }, include: { brand: { select: { name: true } } } }).then((p) => (p ? `${p.name} — ${p.brand.name}` : ""))) ?? "";
  if (targetType === "brand") label = (await db().brand.findUnique({ where: { id: targetId } }))?.name ?? "";
  if (targetType === "review") label = await db().review.findUnique({ where: { id: targetId }, include: { product: { select: { name: true } } } }).then((r) => (r ? `Review on ${r.product.name} (${r.rating}★): “${r.body.slice(0, 80)}”` : ""));
  if (targetType === "comment") label = await db().productComment.findUnique({ where: { id: targetId }, include: { product: { select: { name: true } } } }).then((c) => (c ? `Comment on ${c.product.name}: “${c.body.slice(0, 80)}”` : ""));
  if (targetType === "post_comment") label = await db().postComment.findUnique({ where: { id: targetId } }).then((c) => (c ? `Comment on a post: “${c.body.slice(0, 80)}”` : ""));
  if (!label) return fail("That item no longer exists.");

  const brand = user.sellerBrandId ? await db().brand.findUnique({ where: { id: user.sellerBrandId }, select: { id: true, name: true } }) : null;
  await db().report.create({
    data: {
      id: newId("rpt"),
      reporterId: user.id,
      reporterName: brand ? `${brand.name} (brand)` : user.name,
      reporterBrandId: brand?.id ?? null,
      targetType,
      targetId,
      targetLabel: label,
      reason,
      details: String(details ?? "").trim().slice(0, 500),
    },
  });
  return ok("Thanks — our team will review this.");
}

export async function markNotificationsReadAction(): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  await db().notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
}
