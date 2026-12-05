/**
 * Product popularity — phase 0 of docs/recommendations.md (D-051).
 *
 * score = weighted engagement counts + weighted units sold.
 * Weights follow the signal table in docs/recommendations.md §2. Units sold
 * count only seller orders that were not cancelled or refunded. When the
 * backend exists this becomes a `product_scores` row recomputed by a job.
 */
import { orders } from "@/lib/mock/accounts";
import type { Product } from "@/lib/types";

export const POPULARITY_WEIGHTS = {
  likes: 3,
  saves: 4,
  reposts: 4,
  shares: 3,
  comments: 2,
  unitsSold: 8,
} as const;

function unitsSold(productId: string): number {
  return orders
    .flatMap((o) => o.sellerOrders)
    .filter((so) => so.status !== "cancelled" && so.status !== "refunded")
    .flatMap((so) => so.lines)
    .filter((l) => l.productId === productId)
    .reduce((n, l) => n + l.quantity, 0);
}

export function popularityScore(p: Product): number {
  const w = POPULARITY_WEIGHTS;
  const c = p.counts;
  return (
    c.likes * w.likes +
    c.saves * w.saves +
    c.reposts * w.reposts +
    c.shares * w.shares +
    c.comments * w.comments +
    unitsSold(p.id) * w.unitsSold
  );
}
