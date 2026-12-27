import type { Metadata } from "next";
import { PageHero } from "@/components/site/page-hero";
import { CartView } from "@/components/cart/cart-view";

export const metadata: Metadata = { title: "Cart" };

export default function CartPage() {
  return (
    <>
      <PageHero title="Cart" />
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <CartView />
      </div>
    </>
  );
}
