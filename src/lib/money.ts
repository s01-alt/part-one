/**
 * Money rules for version 1 (docs/version-1-updates.md → "Money").
 *
 * All amounts are integer kobo. Rates come from platform settings and are
 * saved on each seller order — never hard-coded at the call site.
 *
 *   listed       = clothing price + delivery cost   (what the shopper sees)
 *   buyer_pays   = listed − discount
 *   commission   = rate × buyer_pays                (delivery included, D-012)
 *   brand_gets   = buyer_pays − commission
 *   vat          = vatRate × buyer_pays             (added at checkout, D-054)
 *   total        = buyer_pays + vat                 (what the card is charged)
 *
 * Charging commission on the discounted price is how the platform covers its
 * share of a referral discount; there is no second calculation for it.
 * Kept free of imports so it can be unit-tested with plain `node --test`.
 */

export interface PricedLine {
  /** Clothing price per unit (kobo). */
  clothingPrice: number;
  /** Delivery cost per unit, already inside the listed price (kobo). */
  deliveryCost: number;
  quantity: number;
}

export interface MoneyRates {
  /** e.g. 0.1 = 10% */
  commissionRate: number;
  /** e.g. 0.075 = 7.5% */
  vatRate: number;
}

export interface SellerOrderMoney {
  /** Σ (clothing + delivery) × quantity */
  listedSubtotal: number;
  /** Delivery cost inside listedSubtotal (kept separate for the brand's records). */
  deliveryIncluded: number;
  discount: number;
  buyerPays: number;
  vat: number;
  total: number;
  commissionRate: number;
  commission: number;
  brandGets: number;
}

/** Prices one brand's part of a checkout. `discount` is in kobo (0 when no referral). */
export function priceSellerOrder(lines: PricedLine[], rates: MoneyRates, discount = 0): SellerOrderMoney {
  const listedSubtotal = lines.reduce((n, l) => n + (l.clothingPrice + l.deliveryCost) * l.quantity, 0);
  const deliveryIncluded = lines.reduce((n, l) => n + l.deliveryCost * l.quantity, 0);
  const safeDiscount = Math.max(0, Math.min(Math.round(discount), listedSubtotal));
  const buyerPays = listedSubtotal - safeDiscount;
  const commission = Math.round(buyerPays * rates.commissionRate);
  const vat = Math.round(buyerPays * rates.vatRate);
  return {
    listedSubtotal,
    deliveryIncluded,
    discount: safeDiscount,
    buyerPays,
    vat,
    total: buyerPays + vat,
    commissionRate: rates.commissionRate,
    commission,
    brandGets: buyerPays - commission,
  };
}

/** Discount in kobo for a percentage off the listed subtotal (referral links cap this at 10%). */
export function percentDiscount(listedSubtotal: number, percent: number): number {
  return Math.round(listedSubtotal * (percent / 100));
}
