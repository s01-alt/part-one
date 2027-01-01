/**
 * Database rows → the domain types in lib/types.ts. Server-only.
 * Everything returned is plain JSON (ISO date strings), so it can cross the
 * `use cache` and server → client boundaries.
 */
import type { Prisma } from "@/generated/prisma/client";
import { bpsToRate } from "@/lib/server/settings";
import type {
  Address,
  Brand,
  LagosArea,
  LedgerEntry,
  MarketplaceOrder,
  Notification,
  ProductType,
  ProductWithBrand,
  SellerOrder,
  SellerOrderStatus,
  PaymentStatus,
  StyleTag,
} from "@/lib/types";

export const productInclude = {
  variants: { orderBy: { id: "asc" } },
  images: { orderBy: { position: "asc" } },
  collections: { select: { collectionId: true } },
  brand: { select: { id: true, slug: true, name: true, city: true, tone: true, status: true } },
} satisfies Prisma.ProductInclude;

export type ProductRow = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

export function toProduct(p: ProductRow): ProductWithBrand {
  const listed = p.clothingPrice + p.deliveryCost;
  return {
    id: p.id,
    slug: p.slug,
    brandId: p.brandId,
    name: p.name,
    description: p.description,
    type: p.type as ProductType,
    styles: p.styles as StyleTag[],
    material: p.material,
    careInstructions: p.careInstructions,
    price: listed,
    clothingPrice: p.clothingPrice,
    deliveryCost: p.deliveryCost,
    images: p.images.map((i) => ({ id: i.id, url: i.url, alt: i.alt || p.name })),
    variants: p.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      size: v.size,
      color: { name: v.colorName, hex: v.colorHex },
      stock: v.stock,
      // Variant price is stored as clothing price; the listed price adds delivery.
      price: v.price != null ? v.price + p.deliveryCost : null,
    })),
    status: p.status === "active" ? "active" : p.status === "removed" ? "removed" : "inactive",
    tone: p.tone,
    ratingAvg: p.ratingAvg,
    ratingCount: p.ratingCount,
    counts: { likes: p.likeCount, saves: p.saveCount, reposts: p.repostCount, shares: p.shareCount, comments: p.commentCount },
    collectionIds: p.collections.map((c) => c.collectionId),
    createdAt: p.createdAt.toISOString(),
    brand: { id: p.brand.id, slug: p.brand.slug, name: p.brand.name, city: p.brand.city, tone: p.brand.tone },
  };
}

/** Listed = active, from an approved brand, and in stock (docs/backend/database.md). */
export function isListedRow(p: ProductRow): boolean {
  return p.status === "active" && p.brand.status === "approved" && p.variants.some((v) => v.stock > 0);
}

export type BrandRow = Prisma.BrandGetPayload<object>;

export function toBrand(b: BrandRow): Brand {
  return {
    id: b.id,
    slug: b.slug,
    name: b.name,
    tagline: b.tagline,
    description: b.description,
    city: b.city,
    logoUrl: b.logoUrl,
    bannerUrl: b.bannerUrl,
    tone: b.tone,
    socials: (b.socials ?? {}) as Brand["socials"],
    status: b.status === "suspended" ? "suspended" : "approved",
    defaultDeliveryCost: b.defaultDeliveryCost,
    deliveryAreas: b.deliveryAreas as LagosArea[],
    followerCount: b.followerCount,
    ratingAvg: b.ratingAvg,
    ratingCount: b.ratingCount,
    createdAt: b.createdAt.toISOString(),
  };
}

export const sellerOrderInclude = {
  lines: { orderBy: { id: "asc" } },
  events: { orderBy: { createdAt: "asc" } },
  brand: { select: { slug: true } },
} satisfies Prisma.SellerOrderInclude;

export type SellerOrderRow = Prisma.SellerOrderGetPayload<{ include: typeof sellerOrderInclude }>;

export function toSellerOrder(so: SellerOrderRow, orderNumber: number): SellerOrder {
  return {
    id: so.id,
    number: `${orderNumber}-${so.suffix}`,
    marketplaceOrderId: so.orderId,
    brandId: so.brandId,
    brandName: so.brandName,
    brandSlug: so.brand.slug,
    status: so.status as SellerOrderStatus,
    lines: so.lines.map((l) => ({
      id: l.id,
      productId: l.productId,
      productSlug: l.productSlug,
      productName: l.productName,
      productType: l.productType as ProductType,
      tone: l.tone,
      variantId: l.variantId,
      variantLabel: l.variantLabel,
      unitPrice: l.unitPrice,
      clothingPrice: l.clothingPrice,
      deliveryCost: l.deliveryCost,
      quantity: l.quantity,
    })),
    listedSubtotal: so.listedSubtotal,
    deliveryIncluded: so.deliveryIncluded,
    discount: so.discount,
    buyerPays: so.buyerPays,
    vat: so.vat,
    total: so.total,
    commissionRate: bpsToRate(so.commissionRateBps),
    commission: so.commission,
    brandGets: so.brandGets,
    receivedAt: so.receivedAt?.toISOString() ?? null,
    history: so.events
      .filter((e) => e.status !== "pending_payment")
      .map((e) => ({ status: e.status as SellerOrderStatus, at: e.createdAt.toISOString(), note: e.note ?? undefined })),
  };
}

export const orderInclude = {
  sellerOrders: { include: sellerOrderInclude, orderBy: { suffix: "asc" } },
  payments: { orderBy: { createdAt: "desc" }, take: 1 },
  customer: { select: { name: true } },
} satisfies Prisma.OrderInclude;

export type OrderRow = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

export function toOrder(o: OrderRow): MarketplaceOrder {
  return {
    id: o.id,
    number: String(o.number),
    customerId: o.customerId,
    customerName: o.customer.name,
    shippingAddress: o.shippingAddress as unknown as Address,
    paymentReference: o.payments[0]?.reference ?? "",
    paymentStatus: o.paymentStatus as PaymentStatus,
    paidAt: o.paidAt?.toISOString() ?? null,
    sellerOrders: o.sellerOrders.map((so) => toSellerOrder(so, o.number)),
    total: o.total,
    createdAt: o.createdAt.toISOString(),
  };
}

export function toLedgerEntry(e: Prisma.LedgerEntryGetPayload<{ include: { sellerOrder: { select: { suffix: true; order: { select: { number: true } } } } } }>): LedgerEntry {
  return {
    id: e.id,
    brandId: e.brandId,
    type: e.type as LedgerEntry["type"],
    amount: e.amount,
    sellerOrderNumber: e.sellerOrder ? `${e.sellerOrder.order.number}-${e.sellerOrder.suffix}` : null,
    state: e.state as LedgerEntry["state"],
    description: e.description,
    createdAt: e.createdAt.toISOString(),
  };
}

export function toNotification(n: Prisma.NotificationGetPayload<object>): Notification {
  return {
    id: n.id,
    type: n.type as Notification["type"],
    title: n.title,
    body: n.body,
    href: n.href,
    readAt: n.readAt?.toISOString() ?? null,
    createdAt: n.createdAt.toISOString(),
  };
}
