"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatNaira } from "@/lib/format";
import { brandsNotDeliveringTo, computeTotals, useCart, useCartHydrated } from "@/lib/store/cart";
import { useDeliveryArea } from "@/lib/store/delivery-area";
import { LAGOS_AREAS, type LagosArea } from "@/lib/types";

export const PREVIEW_ORDER_KEY = "partone-preview-order";



/**
 * Checkout. Real flow (docs/backend/payments.md):
 *  1. POST /v1/checkout { cartId, address } → backend re-prices, creates a
 *     pending MarketplaceOrder + SellerOrders, initialises a Paystack
 *     transaction and returns { authorizationUrl, reference }.
 *  2. Browser goes to Paystack (or opens Paystack Inline).
 *  3. Paystack calls our webhook; the backend verifies, decrements stock and
 *     marks the order Paid. The callback page polls GET /v1/me/orders/:id.
 */
export function CheckoutForm({ defaultName }: { defaultName: string }) {
  const hydrated = useCartHydrated();
  const lines = useCart((s) => s.lines);
  const clear = useCart((s) => s.clear);
  const router = useRouter();
  const savedArea = useDeliveryArea((s) => s.area);
  const setSavedArea = useDeliveryArea((s) => s.setArea);
  const [area, setArea] = useState<LagosArea | "">(savedArea ?? "");

  if (!hydrated) return <div className="h-96 animate-pulse rounded-lg bg-muted" />;
  if (!lines.length) {
    return (
      <p>
        Your cart is empty.{" "}
        <Link href="/shop" className="underline">
          Go shopping
        </Link>
        .
      </p>
    );
  }
  const totals = computeTotals(lines);
  // The checkout address is what counts: block brands that don't deliver to it.
  const blocked = brandsNotDeliveringTo(totals.groups, area || null);

  return (
    <form
      className="grid gap-10 lg:grid-cols-[1fr_380px]"
      onSubmit={(e) => {
        e.preventDefault();
        if (!area || blocked.length) return;
        // PREVIEW: real flow redirects to Paystack and confirms via webhook.
        const fd = new FormData(e.currentTarget);
        try {
          sessionStorage.setItem(
            PREVIEW_ORDER_KEY,
            JSON.stringify({
              totals,
              address: { name: fd.get("fullName"), line1: fd.get("line1"), area, city: fd.get("city"), state: "Lagos" },
            }),
          );
        } catch {
          // storage unavailable — confirmation page shows a generic message
        }
        clear();
        router.push("/checkout/confirmation");
      }}
    >
      <fieldset className="flex flex-col gap-5">
        <legend className="mb-4 text-lg font-semibold">Delivery details</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="fullName" label="Full name" defaultValue={defaultName} autoComplete="name" />
          <div className="flex flex-col gap-2">
            <Field id="phone" label="Phone number" type="tel" placeholder="+234…" autoComplete="tel" />
            <span className="text-xs text-muted-foreground">
              Only the brands in this order see it, after payment. You&apos;ll verify it once on WhatsApp.
            </span>
          </div>
        </div>
        <Field id="line1" label="Street address" autoComplete="address-line1" />
        <Field id="line2" label="Apartment, landmark (optional)" required={false} autoComplete="address-line2" />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="area">Area (Lagos)</Label>
            <select
              id="area"
              name="area"
              required
              value={area}
              onChange={(e) => {
                const v = e.target.value as LagosArea | "";
                setArea(v);
                setSavedArea(v || null);
              }}
              className="h-10 rounded-md border border-input bg-transparent px-3 text-sm"
            >
              <option value="">Choose your area</option>
              {LAGOS_AREAS.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </div>
          <Field id="city" label="Neighbourhood / landmark" autoComplete="address-level2" />
        </div>
        {blocked.length > 0 && (
          <p role="alert" className="rounded-sm bg-card px-4 py-3 text-sm shadow-sm ring-1 ring-destructive/40">
            {blocked.map((g) => g.brandName).join(", ")} {blocked.length === 1 ? "doesn't" : "don't"} deliver to {area}.
            Remove {blocked.length === 1 ? "those items" : "their items"} from your cart or choose another area.
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          We deliver in Lagos only for now. Each brand delivers its own items to this address and updates the status in
          your orders. You confirm when each part arrives.
        </p>
      </fieldset>

      <aside className="h-fit rounded-sm bg-card shadow-sm ring-1 ring-black/5 p-5 lg:sticky lg:top-24">
        <h2 className="mb-4 text-lg font-semibold">Your order</h2>
        <ul className="flex flex-col gap-4 text-sm">
          {totals.groups.map((g) => (
            <li key={g.brandId} className="flex flex-col gap-1 border-b pb-3">
              <span className="font-medium">{g.brandName}</span>
              {g.lines.map((l) => (
                <span key={l.variantId} className="flex justify-between text-muted-foreground">
                  <span>
                    {l.quantity} × {l.productName} ({l.size})
                  </span>
                  <span>{formatNaira(l.unitPrice * l.quantity)}</span>
                </span>
              ))}
              <span className="text-xs text-muted-foreground">Delivery included</span>
            </li>
          ))}
        </ul>
        <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1 text-sm">
          <dt className="text-muted-foreground">VAT (7.5%)</dt>
          <dd>{formatNaira(totals.vat)}</dd>
          <dt className="mt-2 text-base font-semibold">Total</dt>
          <dd className="mt-2 text-base font-semibold">{formatNaira(totals.total)}</dd>
        </dl>
        <Button type="submit" variant="brand" className="mt-5 h-12 w-full text-sm" disabled={!area || blocked.length > 0}>
          <Lock data-icon="inline-start" /> Pay {formatNaira(totals.total)} with Paystack
        </Button>
        <p className="mt-3 text-center text-xs text-muted-foreground">
          Preview: payments aren&apos;t live yet, so no money is taken.
        </p>
      </aside>
    </form>
  );
}

function Field({
  id,
  label,
  required = true,
  ...rest
}: { id: string; label: string; required?: boolean } & React.ComponentProps<typeof Input>) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} required={required} className="h-10" {...rest} />
    </div>
  );
}
