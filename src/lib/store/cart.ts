"use client";

/**
 * Guest cart (Zustand, persisted to localStorage).
 *
 * The cart lives on the device until the backend exists. Later:
 *  - signed-out: this local cart stays as is;
 *  - on sign-in: POST /v1/cart/merge sends these lines to the server cart;
 *  - signed-in: the server cart is the source of truth (TanStack Query).
 * Prices and stock stored here are a snapshot for display only. The backend
 * re-prices and re-checks stock at checkout.
 */
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { VAT_RATE, COMMISSION_RATE } from "@/lib/format";
import { percentDiscount, priceSellerOrder, type MoneyRates, type SellerOrderMoney } from "@/lib/money";
import type { Kobo, LagosArea, ProductType } from "@/lib/types";

export interface CartLine {
  variantId: string;
  /** Used to match referral-eligible products (older carts may lack it). */
  productId?: string;
  productSlug: string;
  productName: string;
  productType: ProductType;
  tone: string;
  brandId: string;
  brandSlug: string;
  brandName: string;
  /** Areas the brand delivers to (snapshot; checkout re-checks). */
  brandDeliveryAreas: LagosArea[];
  size: string;
  colorName: string;
  /** Listed price per item: clothing + delivery. */
  unitPrice: Kobo;
  clothingPrice: Kobo;
  deliveryCost: Kobo;
  maxStock: number;
  quantity: number;
}

interface CartState {
  lines: CartLine[];
  add: (line: Omit<CartLine, "quantity">, quantity?: number) => void;
  setQuantity: (variantId: string, quantity: number) => void;
  remove: (variantId: string) => void;
  clear: () => void;
}

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      add: (line, quantity = 1) =>
        set((s) => {
          const existing = s.lines.find((l) => l.variantId === line.variantId);
          if (existing) {
            return {
              lines: s.lines.map((l) =>
                l.variantId === line.variantId
                  ? { ...l, quantity: Math.min(l.quantity + quantity, line.maxStock) }
                  : l,
              ),
            };
          }
          return { lines: [...s.lines, { ...line, quantity: Math.min(quantity, line.maxStock) }] };
        }),
      setQuantity: (variantId, quantity) =>
        set((s) => ({
          lines: s.lines
            .map((l) =>
              l.variantId === variantId
                ? { ...l, quantity: Math.max(0, Math.min(quantity, l.maxStock)) }
                : l,
            )
            .filter((l) => l.quantity > 0),
        })),
      remove: (variantId) => set((s) => ({ lines: s.lines.filter((l) => l.variantId !== variantId) })),
      clear: () => set({ lines: [] }),
    }),
    {
      name: "partone-cart-v2", // v2: delivery included in the price
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
    },
  ),
);

/** True once the persisted cart has loaded on the client (avoids hydration mismatch). */
export function useCartHydrated(): boolean {
  return useSyncExternalStore(
    (cb) => useCart.persist.onFinishHydration(cb),
    () => useCart.persist.hasHydrated(),
    () => false,
  );
}

export function useCartCount(): number {
  const hydrated = useCartHydrated();
  const count = useCart((s) => s.lines.reduce((n, l) => n + l.quantity, 0));
  return hydrated ? count : 0;
}

// ---------------------------------------------------------------------------
// Totals — mirrors how the backend will split one checkout into seller orders.
// ---------------------------------------------------------------------------

export interface SellerGroup extends SellerOrderMoney {
  brandId: string;
  brandSlug: string;
  brandName: string;
  brandDeliveryAreas: LagosArea[];
  lines: CartLine[];
}

export interface CartTotals {
  groups: SellerGroup[];
  /** Σ listed prices (delivery included) minus discounts. */
  buyerPays: Kobo;
  vat: Kobo;
  total: Kobo;
}

/** A brand referral link the shopper arrived through (checked again on the server). */
export interface CartReferral {
  code: string;
  brandId: string;
  brandName: string;
  /** Basis points: 1000 = 10%. */
  discountBps: number;
  /** Eligible products; empty = all of the brand's products. */
  productIds: string[];
}

export const DEFAULT_RATES: MoneyRates = { commissionRate: COMMISSION_RATE, vatRate: VAT_RATE };

/**
 * Groups lines by brand. Each group becomes one seller order at checkout and is
 * priced with the shared money rules (lib/money.ts). Display only: the server
 * re-prices at checkout with the same function.
 */
export function computeTotals(lines: CartLine[], rates: MoneyRates = DEFAULT_RATES, referral: CartReferral | null = null): CartTotals {
  const map = new Map<string, CartLine[]>();
  for (const l of lines) map.set(l.brandId, [...(map.get(l.brandId) ?? []), l]);
  const groups: SellerGroup[] = [...map.values()].map((ls) => {
    let discount = 0;
    if (referral && referral.brandId === ls[0].brandId) {
      const eligible = ls.filter((l) => !referral.productIds.length || (l.productId && referral.productIds.includes(l.productId)));
      discount = percentDiscount(eligible.reduce((n, l) => n + (l.clothingPrice + l.deliveryCost) * l.quantity, 0), referral.discountBps / 100);
    }
    return {
      brandId: ls[0].brandId,
      brandSlug: ls[0].brandSlug,
      brandName: ls[0].brandName,
      brandDeliveryAreas: ls[0].brandDeliveryAreas,
      lines: ls,
      ...priceSellerOrder(ls, rates, discount),
    };
  });
  return {
    groups,
    buyerPays: groups.reduce((n, g) => n + g.buyerPays, 0),
    vat: groups.reduce((n, g) => n + g.vat, 0),
    total: groups.reduce((n, g) => n + g.total, 0),
  };
}

/** Brands in the cart that don't deliver to the chosen area. */
export function brandsNotDeliveringTo(groups: SellerGroup[], area: LagosArea | null): SellerGroup[] {
  if (!area) return [];
  return groups.filter((g) => !g.brandDeliveryAreas.includes(area));
}
