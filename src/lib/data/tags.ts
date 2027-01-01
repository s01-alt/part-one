/** Cache tags for `use cache` reads (lib/data/catalog.ts) and the actions that expire them. */
export const TAGS = {
  catalog: "catalog",
  posts: "posts",
  product: (slug: string) => `product:${slug}`,
  brand: (slug: string) => `brand:${slug}`,
  post: (id: string) => `post:${id}`,
} as const;
