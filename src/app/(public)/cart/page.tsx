import type { Metadata } from "next";
import { PageHero } from "@/components/site/page-hero";
import { Suspense } from "react";
import { connection } from "next/server";
import { CartView } from "@/components/cart/cart-view";
import { getSettings } from "@/lib/server/settings";

export const metadata: Metadata = { title: "Cart" };

export default function CartPage() {
  return (
    <>
      <PageHero title="Cart" />
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-muted" aria-busy aria-label="Loading cart" />}>
          <CartWithRates />
        </Suspense>
      </div>
    </>
  );
}

async function CartWithRates() {
  await connection(); // read the rates per request, so a settings change applies at once
  const settings = await getSettings();
  return <CartView rates={{ commissionRate: settings.defaultCommissionRate, vatRate: settings.vatRate }} />;
}
