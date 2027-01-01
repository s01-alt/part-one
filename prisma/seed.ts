/**
 * Seeds the database with the existing mock catalogue, demo accounts and
 * sample orders, so every screen has data in development.
 *
 *   npm run db:seed          → seeds an empty database (skips if brands exist)
 *   SEED_RESET=1 npm run db:seed → empties every table first (local databases only)
 *
 * Brand names in the mock data are real Nigerian labels (D-052). Replace them
 * before going public unless each brand has agreed.
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { brands, collections } from "../src/lib/mock/brands";
import { comments, products, reviews } from "../src/lib/mock/products";
import { posts } from "../src/lib/mock/posts";
import {
  followedBrandIds,
  ledger,
  likedProductSlugs,
  notificationsByUser,
  orders,
  payouts,
  reports,
  reposts,
  savedProductSlugs,
  sellerApplications,
  users,
} from "../src/lib/mock/accounts";

try {
  process.loadEnvFile(".env");
} catch {
  // rely on the real environment
}

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
const bps = (rate: number) => Math.round(rate * 10_000);

async function reset() {
  const host = new URL(url!).hostname;
  if (!["localhost", "127.0.0.1"].includes(host)) throw new Error(`SEED_RESET refused for non-local host ${host}`);
  const tables = await db.$queryRawUnsafe<{ tablename: string }[]>(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'",
  );
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
  await db.$executeRawUnsafe(`ALTER SEQUENCE "orders_number_seq" RESTART WITH 1001`);
}

async function main() {
  if (process.env.SEED_RESET === "1") await reset();
  if ((await db.brand.count()) > 0) {
    console.log("Database already has brands — skipping seed (use SEED_RESET=1 on a local database).");
    return;
  }

  await db.platformSettings.create({ data: { id: "default", commissionRateBps: 1000, vatRateBps: 750, maxReferralDiscountBps: 1000 } });

  // Brands first (users reference a brand for one-login-per-brand).
  for (const b of brands) {
    await db.brand.create({
      data: {
        id: b.id,
        slug: b.slug,
        name: b.name,
        tagline: b.tagline,
        description: b.description,
        city: b.city,
        tone: b.tone,
        socials: b.socials as object,
        status: b.status === "suspended" ? "suspended" : "approved",
        defaultDeliveryCost: b.defaultDeliveryCost,
        deliveryAreas: b.deliveryAreas,
        followerCount: b.followerCount,
        ratingAvg: b.ratingAvg,
        ratingCount: b.ratingCount,
        createdAt: new Date(b.createdAt),
      },
    });
  }

  const phones: Record<string, string> = { usr_customer: "+234 801 000 0001", usr_tobi: "+234 802 000 0002" };
  for (const u of users) {
    await db.user.create({
      data: {
        id: u.id,
        email: u.email.toLowerCase(),
        name: u.name,
        sellerBrandId: u.sellerBrandId,
        adminRole: u.adminRole,
        status: u.status,
        phone: phones[u.id] ?? null,
        phoneVerifiedAt: phones[u.id] ? new Date("2026-11-01T10:00:00Z") : null,
        createdAt: new Date(u.createdAt),
      },
    });
  }

  for (const p of products) {
    await db.product.create({
      data: {
        id: p.id,
        slug: p.slug,
        brandId: p.brandId,
        name: p.name,
        description: p.description,
        type: p.type,
        styles: p.styles,
        material: p.material,
        careInstructions: p.careInstructions,
        clothingPrice: p.clothingPrice,
        deliveryCost: p.deliveryCost,
        status: p.status,
        tone: p.tone,
        ratingAvg: p.ratingAvg,
        ratingCount: p.ratingCount,
        likeCount: p.counts.likes,
        saveCount: p.counts.saves,
        repostCount: p.counts.reposts,
        shareCount: p.counts.shares,
        commentCount: p.counts.comments,
        createdAt: new Date(p.createdAt),
        variants: {
          create: p.variants.map((v) => ({
            id: v.id,
            sku: v.sku,
            size: v.size,
            colorName: v.color.name,
            colorHex: v.color.hex,
            price: v.price != null ? v.price - p.deliveryCost : null,
            stock: v.stock,
          })),
        },
      },
    });
  }

  for (const c of collections) {
    await db.collection.create({
      data: {
        id: c.id,
        brandId: c.brandId,
        slug: c.slug,
        name: c.name,
        description: c.description,
        products: { create: products.filter((p) => p.collectionIds.includes(c.id)).map((p) => ({ productId: p.id })) },
      },
    });
  }

  await db.review.createMany({
    data: reviews.map((r) => ({
      id: r.id,
      productId: r.productId,
      authorName: r.authorName,
      rating: r.rating,
      body: r.body,
      variantLabel: r.variantLabel,
      createdAt: new Date(r.createdAt),
    })),
  });
  await db.productComment.createMany({
    data: comments.map((c) => ({ id: c.id, productId: c.productId, authorName: c.authorName, body: c.body, createdAt: new Date(c.createdAt) })),
  });
  await db.brandPost.createMany({
    data: posts.map((p) => ({
      id: p.id,
      brandId: p.brandId,
      productId: p.productId,
      caption: p.caption,
      imageUrl: p.imageUrl,
      likeCount: p.likes,
      commentCount: p.comments,
      createdAt: new Date(p.createdAt),
    })),
  });
  await db.repost.createMany({
    data: reposts.map((r) => ({ id: r.id, authorName: r.userName, productId: r.productId, caption: r.caption, createdAt: new Date(r.createdAt) })),
  });

  // The demo customer's follows, likes and saves (already inside the seeded counts).
  const bySlug = new Map(products.map((p) => [p.slug, p.id]));
  await db.follow.createMany({ data: followedBrandIds.map((brandId) => ({ userId: "usr_customer", brandId })) });
  await db.productLike.createMany({ data: likedProductSlugs.map((s) => ({ userId: "usr_customer", productId: bySlug.get(s)! })) });
  await db.productSave.createMany({ data: savedProductSlugs.map((s) => ({ userId: "usr_customer", productId: bySlug.get(s)! })) });

  for (const o of orders) {
    const paid = o.paymentStatus !== "pending";
    await db.order.create({
      data: {
        id: o.id,
        number: Number(o.number),
        customerId: o.customerId,
        shippingAddress: o.shippingAddress as object,
        paymentStatus: o.paymentStatus,
        buyerPays: o.sellerOrders.reduce((n, s) => n + s.buyerPays, 0),
        vat: o.sellerOrders.reduce((n, s) => n + s.vat, 0),
        total: o.total,
        vatRateBps: 750,
        createdAt: new Date(o.createdAt),
        paidAt: paid ? new Date(o.createdAt) : null,
        payments: {
          create: {
            id: `pay_${o.number}`,
            provider: "paystack",
            reference: o.paymentReference,
            amount: o.total,
            status: paid ? "success" : "initialized",
            confirmedBy: paid ? "webhook" : null,
            paidAt: paid ? new Date(o.createdAt) : null,
            createdAt: new Date(o.createdAt),
          },
        },
        sellerOrders: {
          create: o.sellerOrders.map((so) => ({
            id: so.id,
            brandId: so.brandId,
            suffix: so.number.split("-")[1],
            status: so.status,
            brandName: so.brandName,
            listedSubtotal: so.listedSubtotal,
            deliveryIncluded: so.deliveryIncluded,
            discount: so.discount,
            buyerPays: so.buyerPays,
            vat: so.vat,
            total: so.total,
            commissionRateBps: bps(so.commissionRate),
            commission: so.commission,
            brandGets: so.brandGets,
            receivedAt: so.receivedAt ? new Date(so.receivedAt) : null,
            deliveredAt: so.history.find((h) => h.status === "delivered") ? new Date(so.history.find((h) => h.status === "delivered")!.at) : null,
            createdAt: new Date(o.createdAt),
            lines: {
              create: so.lines.map((l) => ({
                id: l.id,
                productId: l.productId,
                variantId: l.variantId,
                productSlug: l.productSlug,
                productName: l.productName,
                productType: l.productType,
                tone: l.tone,
                variantLabel: l.variantLabel,
                unitPrice: l.unitPrice,
                clothingPrice: l.clothingPrice,
                deliveryCost: l.deliveryCost,
                quantity: l.quantity,
              })),
            },
            events: {
              create: so.history.map((h, i) => ({
                id: `evt_${so.id}_${i}`,
                status: h.status,
                note: h.note ?? null,
                actorType: h.status === "paid" ? "system" : h.status === "cancelled" ? "customer" : "seller",
                createdAt: new Date(h.at),
              })),
            },
          })),
        },
      },
    });
  }
  await db.$executeRawUnsafe(`SELECT setval('orders_number_seq', GREATEST((SELECT max(number) FROM orders), 1000))`);

  const soByNumber = new Map(orders.flatMap((o) => o.sellerOrders.map((so) => [so.number, so.id] as const)));
  await db.ledgerEntry.createMany({
    data: ledger.map((e) => ({
      id: e.id,
      brandId: e.brandId,
      sellerOrderId: e.sellerOrderNumber ? soByNumber.get(e.sellerOrderNumber) ?? null : null,
      type: e.type,
      amount: e.amount,
      state: e.state,
      description: e.description,
      createdAt: new Date(e.createdAt),
    })),
  });
  await db.payout.createMany({
    data: payouts.map((p) => ({
      id: p.id,
      brandId: p.brandId,
      amount: p.amount,
      status: p.status === "paid" ? "paid" : "processing",
      reference: p.transferReference,
      note: p.bankLabel,
      createdBy: "usr_founder",
      createdAt: new Date(p.createdAt),
    })),
  });

  for (const [userId, list] of Object.entries(notificationsByUser)) {
    await db.notification.createMany({
      data: list.map((n) => ({ id: n.id, userId, type: n.type, title: n.title, body: n.body, href: n.href, readAt: n.readAt ? new Date(n.readAt) : null, createdAt: new Date(n.createdAt) })),
    });
  }

  await db.report.createMany({
    data: reports.map((r) => ({
      id: r.id,
      reporterName: r.reporterName,
      targetType: r.targetType,
      targetId: r.targetId,
      targetLabel: r.targetLabel,
      reason: r.reason,
      details: r.details,
      status: r.status,
      createdAt: new Date(r.createdAt),
    })),
  });

  // Each sample application belongs to its own applicant account.
  for (const a of sellerApplications) {
    const userId = `usr_applicant_${a.id}`;
    await db.user.create({ data: { id: userId, email: a.email, name: a.contactName } });
    await db.sellerApplication.create({
      data: {
        id: a.id,
        userId,
        brandName: a.brandName,
        contactName: a.contactName,
        email: a.email,
        phone: a.phone,
        location: a.city,
        deliveryAreas: a.deliveryAreas,
        instagram: a.instagram,
        description: a.description,
        styles: a.styles,
        status: a.status,
        createdAt: new Date(a.submittedAt),
      },
    });
  }

  console.log(`Seeded ${brands.length} brands, ${products.length} products, ${orders.length} orders, ${users.length} demo users.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
