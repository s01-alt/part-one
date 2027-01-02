import type { Metadata } from "next";
import { cookies } from "next/headers";
import { PageHero } from "@/components/site/page-hero";
import { Suspense } from "react";
import { CheckoutForm } from "@/components/cart/checkout-form";
import { requireUser } from "@/lib/auth/session";
import { REFERRAL_COOKIE } from "@/lib/orders/constants";
import { loadReferral } from "@/lib/orders/service";
import { getSettings } from "@/lib/server/settings";

export const metadata: Metadata = { title: "Checkout" };

export default function CheckoutPage() {
  return (
    <>
      <PageHero title="Checkout" />
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <Suspense fallback={<div className="h-96 animate-pulse rounded-sm bg-muted" />}>
          <CheckoutGate />
        </Suspense>
      </div>
    </>
  );
}

async function CheckoutGate() {
  const user = await requireUser("/checkout");
  const [settings, referral] = await Promise.all([getSettings(), loadReferral((await cookies()).get(REFERRAL_COOKIE)?.value)]);
  return (
    <CheckoutForm
      defaultName={user.name}
      defaultPhone={user.phone ?? ""}
      phoneVerified={Boolean(user.phoneVerified)}
      whatsappNumber={process.env.WHATSAPP_NUMBER || null}
      rates={{ commissionRate: settings.defaultCommissionRate, vatRate: settings.vatRate }}
      referral={referral && { code: referral.code, brandId: referral.brandId, brandName: referral.brandName, discountBps: referral.discountBps, productIds: referral.productIds }}
    />
  );
}
