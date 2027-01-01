/**
 * Catalogue data access (public pages).
 *
 * Every page reads catalogue data through these functions, never from the
 * database directly. Reads are cached with `use cache` and tagged, so server
 * actions can expire exactly what they changed (lib/data/tags.ts):
 *   - "catalog"          every listing (shop, home, brand pages)
 *   - "product:<slug>"   one product page (counts, reviews, comments)
 *   - "brand:<slug>"     one brand page
 *   - "posts"            brand photo posts
 * Listing filters run in memory over the listed products: fine at v1 scale
 * (hundreds of products). Move them to SQL when the catalogue grows.
 */
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { db } from "@/lib/db/client";
import { popularityScore } from "@/lib/data/popularity";
import { isListedRow, productInclude, toBrand, toProduct } from "@/lib/data/mappers";
import { TAGS } from "@/lib/data/tags";
import type {
  Brand,
  BrandPost,
  CatalogFacets,
  Collection,
  Color,
  Paginated,
  Product,
  ProductComment,
  ProductQuery,
  ProductWithBrand,
  Review,
} from "@/lib/types";

const DEFAULT_PAGE_SIZE = 24;

export function totalStock(p: Product): number {
  return p.variants.reduce((sum, v) => sum + v.stock, 0);
}

export function isListed(p: Product): boolean {
  return p.status === "active" && totalStock(p) > 0;
}

/** Listed products with units sold, the base of every listing. */
async function listedProducts(): Promise<{ product: ProductWithBrand; unitsSold: number }[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.catalog);
  const [rows, sold] = await Promise.all([
    db().product.findMany({
      where: { status: "active", brand: { status: "approved" }, variants: { some: { stock: { gt: 0 } } } },
      include: productInclude,
    }),
    db().orderLine.groupBy({
      by: ["productId"],
      where: { sellerOrder: { status: { in: ["paid", "processing", "shipped", "delivered"] } } },
      _sum: { quantity: true },
    }),
  ]);
  const units = new Map(sold.map((s) => [s.productId, s._sum.quantity ?? 0]));
  return rows.filter(isListedRow).map((r) => ({ product: toProduct(r), unitsSold: units.get(r.id) ?? 0 }));
}

function textScore(p: ProductWithBrand, q: string): number {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const fields = [
    [p.name, 4],
    [p.brand.name, 3],
    [p.styles.join(" "), 2],
    [p.type.replace("-", " "), 2],
    [p.description, 1],
  ] as const;
  let score = 0;
  for (const term of terms) {
    let matched = false;
    for (const [value, weight] of fields) {
      if (value.toLowerCase().includes(term)) {
        score += weight;
        matched = true;
      }
    }
    if (!matched) return 0; // every term must match somewhere
  }
  return score;
}

/** GET /v1/products */
export async function listProducts(query: ProductQuery = {}): Promise<Paginated<ProductWithBrand>> {
  let items = (await listedProducts()).map((x) => x.product);
  const scores = new Map<string, number>();

  if (query.q?.trim()) {
    for (const p of items) scores.set(p.id, textScore(p, query.q));
    items = items.filter((p) => (scores.get(p.id) ?? 0) > 0);
  }
  if (query.brand?.length) items = items.filter((p) => query.brand!.includes(p.brand.slug));
  if (query.style?.length) items = items.filter((p) => p.styles.some((s) => query.style!.includes(s)));
  if (query.type?.length) items = items.filter((p) => query.type!.includes(p.type));
  if (query.size?.length) items = items.filter((p) => p.variants.some((v) => v.stock > 0 && query.size!.includes(v.size)));
  if (query.color?.length)
    items = items.filter((p) => p.variants.some((v) => v.stock > 0 && query.color!.includes(v.color.name.toLowerCase())));
  if (query.minPrice != null) items = items.filter((p) => p.price >= query.minPrice!);
  if (query.maxPrice != null) items = items.filter((p) => p.price <= query.maxPrice!);
  if (query.minRating != null) items = items.filter((p) => p.ratingAvg >= query.minRating!);

  const sort = query.sort ?? (query.q ? "relevance" : "newest");
  items.sort((a, b) => {
    switch (sort) {
      case "price_asc":
        return a.price - b.price;
      case "price_desc":
        return b.price - a.price;
      case "rating":
        return b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount;
      case "relevance":
        return (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0) || b.createdAt.localeCompare(a.createdAt);
      case "newest":
      default:
        return b.createdAt.localeCompare(a.createdAt);
    }
  });

  const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, query.page ?? 1), totalPages);
  return { items: items.slice((page - 1) * pageSize, page * pageSize), page, pageSize, total, totalPages };
}

/** GET /v1/products/new-drops */
export async function listNewDrops(limit = 8): Promise<ProductWithBrand[]> {
  return (await listProducts({ sort: "newest", pageSize: limit })).items;
}

/** GET /v1/products/trending — ranked by popularity (D-051, D-056). */
export async function listTrendingProducts(limit = 8): Promise<ProductWithBrand[]> {
  return (await listedProducts())
    .map(({ product, unitsSold }) => ({ product, score: popularityScore(product, unitsSold) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.product);
}

export type PostWithProduct = BrandPost & { product: ProductWithBrand };

const postInclude = { product: { include: productInclude } } as const;

function toPost(row: Awaited<ReturnType<typeof findPosts>>[number]): PostWithProduct {
  return {
    id: row.id,
    brandId: row.brandId,
    productId: row.productId,
    caption: row.caption,
    imageUrl: row.imageUrl,
    likes: row.likeCount,
    comments: row.commentCount,
    createdAt: row.createdAt.toISOString(),
    product: toProduct(row.product),
  };
}

function findPosts(where: { brandId?: { in: string[] } | string }, limit: number) {
  return db().brandPost.findMany({
    where: { deletedAt: null, brand: { status: "approved" }, ...where },
    include: postInclude,
    orderBy: { createdAt: "desc" },
    take: limit * 2,
  });
}

/** GET /v1/posts — brand photo posts, newest first, only when the product is listed. */
export async function listBrandPosts(limit = 12): Promise<PostWithProduct[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.posts, TAGS.catalog);
  const rows = await findPosts({}, limit);
  return rows.filter((r) => isListedRow(r.product)).slice(0, limit).map(toPost);
}

/** Posts from the brands a user follows (not cached: per user). */
export async function listFollowingPosts(brandIds: string[], limit = 20): Promise<PostWithProduct[]> {
  if (!brandIds.length) return [];
  const rows = await findPosts({ brandId: { in: brandIds } }, limit);
  return rows.filter((r) => isListedRow(r.product)).slice(0, limit).map(toPost);
}

/** GET /v1/brands/:slug/posts */
export async function listPostsForBrand(brandId: string, limit = 12): Promise<PostWithProduct[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.posts);
  const rows = await findPosts({ brandId }, limit);
  return rows.filter((r) => isListedRow(r.product)).slice(0, limit).map(toPost);
}

export interface PostCommentView {
  id: string;
  authorName: string;
  body: string;
  createdAt: string;
}

/**
 * Visible comments on a post (hidden ones are left out). Read fresh on every
 * request, not cached: when a brand hides a comment it must disappear at once.
 * Call inside <Suspense>.
 */
export async function listPostComments(postId: string): Promise<PostCommentView[]> {
  await connection();
  const rows = await db().postComment.findMany({
    where: { postId, hiddenAt: null },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "asc" },
    take: 50,
  });
  return rows.map((c) => ({ id: c.id, authorName: c.user.name, body: c.body, createdAt: c.createdAt.toISOString() }));
}

/** GET /v1/products/:slug — inactive or sold-out products too, so links never 404. */
export async function getProduct(slug: string): Promise<ProductWithBrand | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.catalog, TAGS.product(slug));
  const row = await db().product.findUnique({ where: { slug }, include: productInclude });
  if (!row || row.brand.status !== "approved" || row.status === "removed") return null;
  return toProduct(row);
}

/** For generateStaticParams. Falls back to a placeholder when the database can't be reached at build time. */
export async function listProductSlugs(): Promise<string[]> {
  try {
    const rows = await db().product.findMany({ where: { status: "active" }, select: { slug: true }, take: 200 });
    return rows.length ? rows.map((r) => r.slug) : ["__placeholder__"];
  } catch {
    return ["__placeholder__"];
  }
}

export async function listBrandSlugs(): Promise<string[]> {
  try {
    const rows = await db().brand.findMany({ where: { status: "approved" }, select: { slug: true } });
    return rows.length ? rows.map((r) => r.slug) : ["__placeholder__"];
  } catch {
    return ["__placeholder__"];
  }
}

/** GET /v1/products/:id/related — same brand or shared style. */
export async function listRelatedProducts(product: Product, limit = 4): Promise<ProductWithBrand[]> {
  return (await listedProducts())
    .map((x) => x.product)
    .filter((p) => p.id !== product.id)
    .map((p) => ({
      p,
      score:
        (p.brandId === product.brandId ? 2 : 0) +
        p.styles.filter((s) => product.styles.includes(s)).length +
        (p.type === product.type ? 1 : 0),
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.p);
}

/** GET /v1/products/:id/reviews — removed reviews are left out. */
/** Reviews, read fresh (see listPostComments). Call inside <Suspense>. */
export async function listReviews(productId: string): Promise<Review[]> {
  await connection();
  const rows = await db().review.findMany({ where: { productId, removedAt: null }, orderBy: { createdAt: "desc" } });
  return rows.map((r) => ({
    id: r.id,
    productId: r.productId,
    authorName: r.authorName,
    rating: r.rating as Review["rating"],
    body: r.body,
    variantLabel: r.variantLabel,
    brandReply: r.brandReply,
    createdAt: r.createdAt.toISOString(),
  }));
}

/** GET /v1/products/:id/comments — hidden comments are left out. */
/** Visible product comments, read fresh (see listPostComments). Call inside <Suspense>. */
export async function listComments(productId: string): Promise<ProductComment[]> {
  await connection();
  const rows = await db().productComment.findMany({ where: { productId, hiddenAt: null }, orderBy: { createdAt: "desc" } });
  return rows.map((c) => ({ id: c.id, productId: c.productId, authorName: c.authorName, body: c.body, createdAt: c.createdAt.toISOString() }));
}

/** GET /v1/catalog/facets */
export async function getFacets(): Promise<CatalogFacets> {
  const listed = (await listedProducts()).map((x) => x.product);
  const count = <T extends string>(values: T[]) => {
    const m = new Map<T, number>();
    for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
    return m;
  };
  const styleCounts = count(listed.flatMap((p) => p.styles));
  const typeCounts = count(listed.map((p) => p.type));
  const brandCounts = new Map<string, { name: string; count: number }>();
  for (const p of listed) {
    const cur = brandCounts.get(p.brand.slug);
    brandCounts.set(p.brand.slug, { name: p.brand.name, count: (cur?.count ?? 0) + 1 });
  }

  const sizeOrder = ["XS", "S", "M", "L", "XL", "XXL"];
  const sizes = [...new Set(listed.flatMap((p) => p.variants.map((v) => v.size)))].sort((a, b) => {
    const ia = sizeOrder.indexOf(a);
    const ib = sizeOrder.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return Number(a) - Number(b) || a.localeCompare(b);
  });

  const groupOf = (p: Product, size: string): string => {
    if (!/^\d+$/.test(size)) return size === "One size" ? "One size" : "Clothing";
    if (p.type === "sneakers") return "Shoes";
    if (p.type === "accessory") return "Rings";
    return "Waist";
  };
  const GROUP_ORDER = ["Clothing", "Waist", "Shoes", "Rings", "One size"];
  const groups = new Map<string, Set<string>>();
  for (const p of listed)
    for (const v of p.variants) {
      const g = groupOf(p, v.size);
      if (!groups.has(g)) groups.set(g, new Set());
      groups.get(g)!.add(v.size);
    }
  const sizeGroups = GROUP_ORDER.filter((g) => groups.has(g)).map((label) => ({
    label,
    sizes: sizes.filter((s) => groups.get(label)!.has(s)),
  }));

  const colorMap = new Map<string, Color>();
  for (const p of listed) for (const v of p.variants) colorMap.set(v.color.name, v.color);

  const prices = listed.map((p) => p.price);
  return {
    brands: [...brandCounts].map(([slug, b]) => ({ slug, name: b.name, count: b.count })).sort((a, b) => a.name.localeCompare(b.name)),
    styles: [...styleCounts].map(([value, n]) => ({ value, count: n })),
    types: [...typeCounts].map(([value, n]) => ({ value, count: n })),
    sizes,
    sizeGroups,
    colors: [...colorMap.values()],
    priceRange: { min: prices.length ? Math.min(...prices) : 0, max: prices.length ? Math.max(...prices) : 0 },
  };
}

/** GET /v1/brands */
export async function listBrands(): Promise<Brand[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.catalog);
  const rows = await db().brand.findMany({ where: { status: "approved" }, orderBy: { createdAt: "asc" } });
  return rows.map(toBrand);
}

/** GET /v1/brands/:slug */
export async function getBrand(slug: string): Promise<Brand | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.catalog, TAGS.brand(slug));
  const row = await db().brand.findUnique({ where: { slug } });
  return row && row.status === "approved" ? toBrand(row) : null;
}

/** GET /v1/brands/:slug/products */
export async function listBrandProducts(brandId: string): Promise<ProductWithBrand[]> {
  return (await listedProducts())
    .map((x) => x.product)
    .filter((p) => p.brandId === brandId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** GET /v1/brands/:slug/collections */
export async function listBrandCollections(brandId: string): Promise<Collection[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.catalog);
  const rows = await db().collection.findMany({ where: { brandId }, orderBy: { name: "asc" } });
  return rows.map((c) => ({ id: c.id, brandId: c.brandId, slug: c.slug, name: c.name, description: c.description }));
}

/** GET /v1/posts/:id */
export async function getPost(id: string): Promise<PostWithProduct | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAGS.posts, TAGS.post(id));
  const row = await db().brandPost.findFirst({ where: { id, deletedAt: null, brand: { status: "approved" } }, include: postInclude });
  return row ? toPost(row) : null;
}

export async function listPostIds(): Promise<string[]> {
  try {
    const rows = await db().brandPost.findMany({ where: { deletedAt: null }, select: { id: true }, orderBy: { createdAt: "desc" }, take: 50 });
    return rows.length ? rows.map((r) => r.id) : ["__placeholder__"];
  } catch {
    return ["__placeholder__"];
  }
}
