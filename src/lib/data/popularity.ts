/**
 * Product popularity — phase 0 of docs/recommendations.md (D-051).
 *
 * score = weighted engagement counts + weighted units sold.
 * Units sold count only paid seller orders that were not cancelled or refunded
 * (computed in lib/data/catalog.ts from order_lines).
 */
import type { Product } from "@/lib/types";

export const POPULARITY_WEIGHTS = {
  likes: 3,
  saves: 4,
  reposts: 4,
  shares: 3,
  comments: 2,
  unitsSold: 8,
} as const;

export function popularityScore(p: Pick<Product, "counts">, unitsSold = 0): number {
  const w = POPULARITY_WEIGHTS;
  const c = p.counts;
  return (
    c.likes * w.likes +
    c.saves * w.saves +
    c.reposts * w.reposts +
    c.shares * w.shares +
    c.comments * w.comments +
    unitsSold * w.unitsSold
  );
}
