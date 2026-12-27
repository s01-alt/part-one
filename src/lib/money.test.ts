// Run with: node --test src/lib/money.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { percentDiscount, priceSellerOrder } from "./money.ts";

const N = 100; // kobo per naira

test("worked example from docs/version-1-updates.md", () => {
  const lines = [{ clothingPrice: 20_000 * N, deliveryCost: 5_000 * N, quantity: 1 }];
  const discount = percentDiscount(25_000 * N, 10);
  const m = priceSellerOrder(lines, { commissionRate: 0.1, vatRate: 0 }, discount);

  assert.equal(m.listedSubtotal, 25_000 * N);
  assert.equal(m.discount, 2_500 * N);
  assert.equal(m.buyerPays, 22_500 * N);
  assert.equal(m.commission, 2_250 * N);
  assert.equal(m.brandGets, 20_250 * N);
  assert.equal(m.brandGets - m.deliveryIncluded, 15_250 * N); // brand keeps after delivery
});

test("VAT is added on top of what the buyer pays and does not change commission", () => {
  const lines = [{ clothingPrice: 20_000 * N, deliveryCost: 5_000 * N, quantity: 1 }];
  const m = priceSellerOrder(lines, { commissionRate: 0.1, vatRate: 0.075 });
  assert.equal(m.buyerPays, 25_000 * N);
  assert.equal(m.vat, 1_875 * N);
  assert.equal(m.total, 26_875 * N);
  assert.equal(m.commission, 2_500 * N);
});

test("discount never exceeds the listed subtotal", () => {
  const m = priceSellerOrder([{ clothingPrice: 100, deliveryCost: 0, quantity: 1 }], { commissionRate: 0.1, vatRate: 0 }, 500);
  assert.equal(m.buyerPays, 0);
});
