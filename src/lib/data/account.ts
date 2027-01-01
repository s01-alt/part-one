/**
 * Data access for the signed-in customer, seller and admin areas.
 *
 * Every function takes the current user and scopes results to what that user
 * may see (docs/backend/auth-and-rbac.md). Not cached: results are per user.
 * Seller rules: a brand sees only its own orders, and only after payment is
 * confirmed; it sees the buyer's name, phone and address, never their email.
 */
import { db } from "@/lib/db/client";
import {
  isListedRow,
  orderInclude,
  productInclude,
  sellerOrderInclude,
  toBrand,
  toLedgerEntry,
  toNotification,
  toOrder,
  toProduct,
  toSellerOrder,
} from "@/lib/data/mappers";
import { popularityScore } from "@/lib/data/popularity";
import { getSettings } from "@/lib/server/settings";
import { toUser } from "@/lib/auth/store";
import type {
  Address,
  Brand,
  LagosArea,
  LedgerEntry,
  MarketplaceOrder,
  Notification,
  Payout,
  PlatformSettings,
  Product,
  ProductWithBrand,
  Report,
  Repost,
  SellerApplication,
  SellerBalance,
  SellerOrder,
  StyleTag,
  User,
} from "@/lib/types";

// ---------------------------------------------------------------------------
// Customer
// ---------------------------------------------------------------------------

/** GET /v1/me/orders */
export async function listMyOrders(user: User): Promise<MarketplaceOrder[]> {
  const rows = await db().order.findMany({ where: { customerId: user.id }, include: orderInclude, orderBy: { createdAt: "desc" } });
  return rows.map(toOrder);
}

/** GET /v1/me/orders/:id — null (→ 404, not 403) if it belongs to someone else. */
export async function getMyOrder(user: User, id: string): Promise<MarketplaceOrder | null> {
  const row = await db().order.findFirst({ where: { id, customerId: user.id }, include: orderInclude });
  return row ? toOrder(row) : null;
}

/** GET /v1/me/saves, /v1/me/likes */
export async function listMySaved(user: User): Promise<{ saved: ProductWithBrand[]; liked: ProductWithBrand[] }> {
  const [saves, likes] = await Promise.all([
    db().productSave.findMany({ where: { userId: user.id }, include: { product: { include: productInclude } }, orderBy: { createdAt: "desc" } }),
    db().productLike.findMany({ where: { userId: user.id }, include: { product: { include: productInclude } }, orderBy: { createdAt: "desc" } }),
  ]);
  return { saved: saves.map((s) => toProduct(s.product)), liked: likes.map((l) => toProduct(l.product)) };
}

/** GET /v1/me/follows */
export async function listMyFollowedBrands(user: User): Promise<Brand[]> {
  const rows = await db().follow.findMany({ where: { userId: user.id, brand: { status: "approved" } }, include: { brand: true } });
  return rows.map((f) => toBrand(f.brand));
}

export async function listMyFollowedBrandIds(userId: string): Promise<string[]> {
  const rows = await db().follow.findMany({ where: { userId }, select: { brandId: true } });
  return rows.map((r) => r.brandId);
}

/** GET /v1/me/notifications */
export async function listMyNotifications(user: User): Promise<Notification[]> {
  const rows = await db().notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 50 });
  return rows.map(toNotification);
}

export async function countUnreadNotifications(userId: string): Promise<number> {
  return db().notification.count({ where: { userId, readAt: null } });
}

/** Whether the viewer has liked / saved / reposted a product. */
export async function getViewerProductState(userId: string, productId: string) {
  const [liked, saved, reposted] = await Promise.all([
    db().productLike.findUnique({ where: { userId_productId: { userId, productId } } }),
    db().productSave.findUnique({ where: { userId_productId: { userId, productId } } }),
    db().repost.findUnique({ where: { userId_productId: { userId, productId } } }),
  ]);
  return { liked: Boolean(liked), saved: Boolean(saved), reposted: Boolean(reposted) };
}

export async function isFollowing(userId: string, brandId: string): Promise<boolean> {
  return Boolean(await db().follow.findUnique({ where: { userId_brandId: { userId, brandId } } }));
}

export async function likedPostIds(userId: string, postIds: string[]): Promise<string[]> {
  if (!postIds.length) return [];
  const rows = await db().postLike.findMany({ where: { userId, postId: { in: postIds } }, select: { postId: true } });
  return rows.map((r) => r.postId);
}

/**
 * GET /v1/feed/reposts — public community feed, ranked by product popularity
 * (D-051). Two reposts of the same product are never shown back to back.
 */
export async function listRepostFeed(): Promise<(Repost & { product: ProductWithBrand })[]> {
  const rows = await db().repost.findMany({
    include: { product: { include: productInclude }, user: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const ranked = rows
    .filter((r) => isListedRow(r.product))
    .map((r) => {
      const product = toProduct(r.product);
      return {
        id: r.id,
        userName: r.user?.name ?? r.authorName,
        productId: r.productId,
        caption: r.caption,
        createdAt: r.createdAt.toISOString(),
        product,
        score: popularityScore(product),
      };
    })
    .sort((a, b) => b.score - a.score || b.createdAt.localeCompare(a.createdAt));

  const feed: (Repost & { product: ProductWithBrand })[] = [];
  while (ranked.length) {
    const prev = feed.at(-1)?.productId;
    const i = Math.max(0, ranked.findIndex((r) => r.productId !== prev));
    const { score: _score, ...item } = ranked.splice(i, 1)[0];
    void _score;
    feed.push(item);
  }
  return feed;
}

/** The signed-in user's latest brand application, if any. */
export async function getMyApplication(user: User): Promise<SellerApplication | null> {
  const row = await db().sellerApplication.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
  return row ? toApplication(row) : null;
}

/** Reviewable order lines: delivered seller orders with no review yet. */
export async function listReviewableLines(user: User, orderId: string): Promise<string[]> {
  const rows = await db().orderLine.findMany({
    where: { sellerOrder: { orderId, status: "delivered", order: { customerId: user.id } } },
    select: { id: true },
  });
  const reviewed = await db().review.findMany({ where: { orderLineId: { in: rows.map((r) => r.id) } }, select: { orderLineId: true } });
  const done = new Set(reviewed.map((r) => r.orderLineId));
  return rows.map((r) => r.id).filter((id) => !done.has(id));
}

// ---------------------------------------------------------------------------
// Seller — always scoped to user.sellerBrandId
// ---------------------------------------------------------------------------

export interface SellerOrderWithContext extends SellerOrder {
  customerName: string;
  shippingAddress: Address;
  /** Checked on WhatsApp by an admin (v1). */
  phoneVerified: boolean;
  createdAt: string;
}

const VISIBLE_TO_SELLER = ["paid", "processing", "shipped", "delivered", "returned", "refunded", "cancelled"];

async function sellerOrdersFor(brandId: string, id?: string): Promise<SellerOrderWithContext[]> {
  const rows = await db().sellerOrder.findMany({
    // Only after payment is confirmed: a pending order reveals nothing to the brand.
    where: { brandId, status: { in: VISIBLE_TO_SELLER }, ...(id ? { id } : {}) },
    include: {
      ...sellerOrderInclude,
      order: { select: { number: true, shippingAddress: true, createdAt: true, customer: { select: { name: true, phoneVerifiedAt: true } } } },
    },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((so) => ({
    ...toSellerOrder(so, so.order.number),
    customerName: so.order.customer.name,
    shippingAddress: so.order.shippingAddress as unknown as Address,
    phoneVerified: Boolean(so.order.customer.phoneVerifiedAt),
    createdAt: so.order.createdAt.toISOString(),
  }));
}

/** GET /v1/seller/store */
export async function getMyBrand(user: User): Promise<Brand | null> {
  if (!user.sellerBrandId) return null;
  const row = await db().brand.findUnique({ where: { id: user.sellerBrandId } });
  return row ? toBrand(row) : null;
}

/** GET /v1/seller/orders */
export async function listSellerOrders(user: User): Promise<SellerOrderWithContext[]> {
  if (!user.sellerBrandId) return [];
  return sellerOrdersFor(user.sellerBrandId);
}

/** GET /v1/seller/orders/:id — null for another brand's order. */
export async function getSellerOrder(user: User, id: string): Promise<SellerOrderWithContext | null> {
  if (!user.sellerBrandId) return null;
  return (await sellerOrdersFor(user.sellerBrandId, id))[0] ?? null;
}

/** GET /v1/seller/products — includes inactive and sold-out products. */
export async function listSellerProducts(user: User): Promise<Product[]> {
  if (!user.sellerBrandId) return [];
  const rows = await db().product.findMany({
    where: { brandId: user.sellerBrandId, status: { not: "removed" } },
    include: productInclude,
    orderBy: { createdAt: "desc" },
  });
  return rows.map(toProduct);
}

export async function getSellerProduct(user: User, id: string): Promise<Product | null> {
  if (!user.sellerBrandId) return null;
  const row = await db().product.findFirst({ where: { id, brandId: user.sellerBrandId, status: { not: "removed" } }, include: productInclude });
  return row ? toProduct(row) : null;
}

/** GET /v1/seller/balance */
export async function getSellerBalance(user: User): Promise<SellerBalance> {
  if (!user.sellerBrandId) return { pending: 0, available: 0, paidOut: 0 };
  const rows = await db().ledgerEntry.groupBy({ by: ["state", "type"], where: { brandId: user.sellerBrandId }, _sum: { amount: true } });
  const sum = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).reduce((n, r) => n + (r._sum.amount ?? 0), 0);
  return {
    pending: sum((r) => r.state === "pending"),
    available: sum((r) => r.state === "available"),
    paidOut: -sum((r) => r.type === "payout"),
  };
}

/** GET /v1/seller/ledger */
export async function listSellerLedger(user: User): Promise<LedgerEntry[]> {
  if (!user.sellerBrandId) return [];
  const rows = await db().ledgerEntry.findMany({
    where: { brandId: user.sellerBrandId },
    include: { sellerOrder: { select: { suffix: true, order: { select: { number: true } } } } },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(toLedgerEntry);
}

function toPayout(p: { id: string; brandId: string; amount: number; status: string; reference: string; note: string; createdAt: Date }): Payout {
  return {
    id: p.id,
    brandId: p.brandId,
    amount: p.amount,
    status: p.status === "paid" ? "paid" : "processing",
    transferReference: p.reference,
    bankLabel: p.note || "Bank transfer",
    createdAt: p.createdAt.toISOString(),
  };
}

/** GET /v1/seller/payouts */
export async function listSellerPayouts(user: User): Promise<Payout[]> {
  if (!user.sellerBrandId) return [];
  const rows = await db().payout.findMany({ where: { brandId: user.sellerBrandId }, orderBy: { createdAt: "desc" } });
  return rows.map(toPayout);
}

export interface SellerPostView {
  id: string;
  caption: string;
  imageUrl: string | null;
  productName: string;
  productSlug: string;
  likes: number;
  comments: { id: string; authorName: string; body: string; hidden: boolean; createdAt: string }[];
  createdAt: string;
}

/** The brand's posts with every comment (hidden ones marked), for moderation. */
export async function listSellerPosts(user: User): Promise<SellerPostView[]> {
  if (!user.sellerBrandId) return [];
  const rows = await db().brandPost.findMany({
    where: { brandId: user.sellerBrandId, deletedAt: null },
    include: {
      product: { select: { name: true, slug: true } },
      comments: { include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" } },
    },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((p) => ({
    id: p.id,
    caption: p.caption,
    imageUrl: p.imageUrl,
    productName: p.product.name,
    productSlug: p.product.slug,
    likes: p.likeCount,
    comments: p.comments.map((c) => ({ id: c.id, authorName: c.user.name, body: c.body, hidden: Boolean(c.hiddenAt), createdAt: c.createdAt.toISOString() })),
    createdAt: p.createdAt.toISOString(),
  }));
}

export interface SellerReviewView {
  id: string;
  productName: string;
  productSlug: string;
  authorName: string;
  rating: number;
  body: string;
  brandReply: string | null;
  createdAt: string;
}

export async function listSellerReviews(user: User): Promise<SellerReviewView[]> {
  if (!user.sellerBrandId) return [];
  const rows = await db().review.findMany({
    where: { product: { brandId: user.sellerBrandId }, removedAt: null },
    include: { product: { select: { name: true, slug: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return rows.map((r) => ({
    id: r.id,
    productName: r.product.name,
    productSlug: r.product.slug,
    authorName: r.authorName,
    rating: r.rating,
    body: r.body,
    brandReply: r.brandReply,
    createdAt: r.createdAt.toISOString(),
  }));
}

export interface SellerCommentView {
  id: string;
  productName: string;
  productSlug: string;
  authorName: string;
  body: string;
  hidden: boolean;
  createdAt: string;
}

export async function listSellerProductComments(user: User): Promise<SellerCommentView[]> {
  if (!user.sellerBrandId) return [];
  const rows = await db().productComment.findMany({
    where: { product: { brandId: user.sellerBrandId } },
    include: { product: { select: { name: true, slug: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return rows.map((c) => ({
    id: c.id,
    productName: c.product.name,
    productSlug: c.product.slug,
    authorName: c.authorName,
    body: c.body,
    hidden: Boolean(c.hiddenAt),
    createdAt: c.createdAt.toISOString(),
  }));
}

export interface ReferralLinkView {
  id: string;
  code: string;
  discountPercent: number;
  productIds: string[];
  maxUses: number;
  usedCount: number;
  active: boolean;
  createdAt: string;
}

export async function listSellerReferralLinks(user: User): Promise<ReferralLinkView[]> {
  if (!user.sellerBrandId) return [];
  const rows = await db().referralLink.findMany({ where: { brandId: user.sellerBrandId }, orderBy: { createdAt: "desc" } });
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    discountPercent: r.discountBps / 100,
    productIds: r.productIds,
    maxUses: r.maxUses,
    usedCount: r.usedCount,
    active: r.active,
    createdAt: r.createdAt.toISOString(),
  }));
}

// ---------------------------------------------------------------------------
// Admin — callers must check permissions first (requireAdmin)
// ---------------------------------------------------------------------------

export async function adminListOrders(): Promise<MarketplaceOrder[]> {
  const rows = await db().order.findMany({ include: orderInclude, orderBy: { createdAt: "desc" }, take: 200 });
  return rows.map(toOrder);
}

export async function adminGetOrder(id: string): Promise<MarketplaceOrder | null> {
  const row = await db().order.findUnique({ where: { id }, include: orderInclude });
  return row ? toOrder(row) : null;
}

export async function adminListUsers(): Promise<User[]> {
  const rows = await db().user.findMany({ orderBy: { createdAt: "desc" }, take: 500 });
  return rows.map(toUser);
}

export async function adminListBrands(): Promise<Brand[]> {
  const rows = await db().brand.findMany({ orderBy: { createdAt: "desc" } });
  return rows.map(toBrand);
}

function toApplication(a: {
  id: string;
  brandName: string;
  contactName: string;
  email: string;
  phone: string;
  location: string;
  deliveryAreas: string[];
  instagram: string | null;
  description: string;
  styles: string[];
  status: string;
  createdAt: Date;
  decisionNote?: string | null;
  catalogueUrl?: string | null;
}): SellerApplication {
  return {
    id: a.id,
    brandName: a.brandName,
    contactName: a.contactName,
    email: a.email,
    phone: a.phone,
    city: a.location,
    deliveryAreas: a.deliveryAreas as LagosArea[],
    instagram: a.instagram ?? "",
    description: a.description,
    styles: a.styles as StyleTag[],
    status: a.status as SellerApplication["status"],
    submittedAt: a.createdAt.toISOString(),
    reviewNote: a.decisionNote ?? null,
    catalogueUrl: a.catalogueUrl ?? null,
  };
}

export async function adminListApplications(): Promise<SellerApplication[]> {
  const rows = await db().sellerApplication.findMany({ orderBy: { createdAt: "desc" } });
  return rows.map(toApplication);
}

export async function adminListProducts(): Promise<ProductWithBrand[]> {
  const rows = await db().product.findMany({ include: productInclude, orderBy: { createdAt: "desc" } });
  return rows.map((r) => ({ ...toProduct(r), status: r.status === "removed" ? ("removed" as never) : toProduct(r).status }));
}

export async function adminListReports(): Promise<Report[]> {
  const rows = await db().report.findMany({ orderBy: [{ status: "asc" }, { createdAt: "desc" }] });
  return rows.map((r) => ({
    id: r.id,
    targetType: r.targetType as Report["targetType"],
    targetId: r.targetId,
    targetLabel: r.targetLabel,
    reason: r.reason as Report["reason"],
    details: r.details,
    reporterName: r.reporterName,
    status: r.status as Report["status"],
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function adminListPayouts(): Promise<(Payout & { brandName: string })[]> {
  const rows = await db().payout.findMany({ include: { brand: { select: { name: true } } }, orderBy: { createdAt: "desc" } });
  return rows.map((p) => ({ ...toPayout(p), brandName: p.brand.name }));
}

/** Available balance per brand, for recording manual payouts. */
export async function adminBrandBalances(): Promise<{ brandId: string; brandName: string; available: number; pending: number }[]> {
  const [brands, sums] = await Promise.all([
    db().brand.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db().ledgerEntry.groupBy({ by: ["brandId", "state"], _sum: { amount: true } }),
  ]);
  return brands.map((b) => ({
    brandId: b.id,
    brandName: b.name,
    available: sums.filter((s) => s.brandId === b.id && s.state === "available").reduce((n, s) => n + (s._sum.amount ?? 0), 0),
    pending: sums.filter((s) => s.brandId === b.id && s.state === "pending").reduce((n, s) => n + (s._sum.amount ?? 0), 0),
  }));
}

export async function adminGetSettings(): Promise<PlatformSettings> {
  return getSettings();
}

export interface PhoneCheckView {
  id: string;
  userName: string;
  userEmail: string;
  phone: string;
  code: string;
  status: string;
  createdAt: string;
}

export async function adminListPhoneChecks(): Promise<PhoneCheckView[]> {
  const rows = await db().phoneVerification.findMany({
    include: { user: { select: { name: true, email: true } } },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 100,
  });
  return rows.map((r) => ({
    id: r.id,
    userName: r.user.name,
    userEmail: r.user.email,
    phone: r.phone,
    code: r.code,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function adminListWaitlist() {
  const rows = await db().waitlistEntry.findMany({ orderBy: { createdAt: "desc" }, take: 500 });
  return rows.map((w) => ({ id: w.id, name: w.name, email: w.email, role: w.role, city: w.city, createdAt: w.createdAt.toISOString() }));
}

export async function adminListWebhookEvents() {
  const rows = await db().webhookEvent.findMany({ orderBy: { receivedAt: "desc" }, take: 50 });
  return rows.map((w) => ({
    id: w.id,
    provider: w.provider,
    eventType: w.eventType,
    eventKey: w.eventKey,
    signatureValid: w.signatureValid,
    status: w.status,
    error: w.error,
    receivedAt: w.receivedAt.toISOString(),
  }));
}
