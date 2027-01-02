"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatNaira } from "@/lib/format";
import type { MoneyRates } from "@/lib/money";
import { checkoutAction } from "@/lib/orders/actions";
import { brandsNotDeliveringTo, computeTotals, useCart, useCartHydrated, type CartReferral } from "@/lib/store/cart";
import { useDeliveryArea } from "@/lib/store/delivery-area";
import { LAGOS_AREAS, type LagosArea } from "@/lib/types";


/**
 * Checkout:
 *  1. checkoutAction re-prices on the server, checks delivery areas and stock,
 *     reserves stock, creates the order and starts the payment.
 *  2. The browser goes to the payment page (Paystack test mode, or the fake
 *     Paystack page in development).
 *  3. The webhook marks the order paid; the confirmation page shows the result.
 */
export function CheckoutForm({
  defaultName,
  defaultPhone,
  phoneVerified,
  whatsappNumber,
  rates,
  referral,
}: {
  defaultName: string;
  defaultPhone: string;
  phoneVerified: boolean;
  whatsappNumber: string | null;
  rates: MoneyRates;
  referral: CartReferral | null;
}) {
  const hydrated = useCartHydrated();
  const lines = useCart((s) => s.lines);
  const clear = useCart((s) => s.clear);
  const savedArea = useDeliveryArea((s) => s.area);
  const setSavedArea = useDeliveryArea((s) => s.setArea);
  const [area, setArea] = useState<LagosArea | "">(savedArea ?? "");
  const [error, setError] = useState<string | null>(null);
  const [phoneCode, setPhoneCode] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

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
  const totals = computeTotals(lines, rates, referral);
  const discount = totals.groups.reduce((n, g) => n + g.discount, 0);
  // The checkout address is what counts: block brands that don't deliver to it.
  const blocked = brandsNotDeliveringTo(totals.groups, area || null);

  return (
    <form
      className="grid gap-10 lg:grid-cols-[1fr_380px]"
      onSubmit={(e) => {
        e.preventDefault();
        if (!area || blocked.length) return;
        const fd = new FormData(e.currentTarget);
        setError(null);
        setPhoneCode(null);
        startTransition(async () => {
          const res = await checkoutAction({
            lines: lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
            address: {
              fullName: String(fd.get("fullName") ?? ""),
              phone: String(fd.get("phone") ?? ""),
              line1: String(fd.get("line1") ?? ""),
              line2: String(fd.get("line2") ?? ""),
              area,
              city: String(fd.get("city") ?? ""),
            },
            referralCode: referral?.code ?? null,
          });
          if (!res.ok) {
            if (res.phoneCode) setPhoneCode(res.phoneCode);
            else setError(res.error);
            return;
          }
          clear();
          window.location.assign(res.authorizationUrl);
        });
      }}
    >
      <fieldset className="flex flex-col gap-5" disabled={pending}>
        <legend className="mb-4 text-lg font-semibold">Delivery details</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="fullName" label="Full name" defaultValue={defaultName} autoComplete="name" />
          <div className="flex flex-col gap-2">
            <Field id="phone" label="Phone number" type="tel" placeholder="0803 000 0000" defaultValue={defaultPhone} autoComplete="tel" />
            <span className="text-xs text-muted-foreground">
              Only the brands in this order see it, after payment.{" "}
              {phoneVerified ? "Verified." : "New numbers are verified once on WhatsApp before the first payment."}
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
              {g.discount > 0 && (
                <span className="flex justify-between text-muted-foreground">
                  <span>Referral discount ({referral?.code})</span>
                  <span>−{formatNaira(g.discount)}</span>
                </span>
              )}
              <span className="text-xs text-muted-foreground">Delivery included</span>
            </li>
          ))}
        </ul>
        <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1 text-sm">
          {discount > 0 && (
            <>
              <dt className="text-muted-foreground">You save</dt>
              <dd data-testid="checkout-discount">{formatNaira(discount)}</dd>
            </>
          )}
          <dt className="text-muted-foreground">Items, delivery included</dt>
          <dd data-testid="checkout-buyer-pays">{formatNaira(totals.buyerPays)}</dd>
          {rates.vatRate > 0 && (
            <>
              <dt className="text-muted-foreground">VAT ({+(rates.vatRate * 100).toFixed(2)}%)</dt>
              <dd>{formatNaira(totals.vat)}</dd>
            </>
          )}
          <dt className="mt-2 text-base font-semibold">Total</dt>
          <dd className="mt-2 text-base font-semibold" data-testid="checkout-total">
            {formatNaira(totals.total)}
          </dd>
        </dl>
        {referral && !discount && (
          <p className="mt-3 text-xs text-muted-foreground">
            Referral {referral.code} from {referral.brandName} applies only to that brand&apos;s items.
          </p>
        )}
        {phoneCode && (
          <section role="alert" aria-label="Verify your phone" className="mt-3 rounded-sm border-2 border-foreground bg-card p-4 text-sm">
            <h3 className="font-semibold">Verify your phone to pay</h3>
            <p className="mt-1">
              Send this code on WhatsApp{whatsappNumber ? ` to ${whatsappNumber}` : " to Part One"} from the number you entered. We check it by
              hand, usually within a day. Then come back and tap Pay again: your cart is saved.
            </p>
            <p className="mt-3 font-mono text-2xl font-bold tracking-widest" data-testid="phone-code">
              {phoneCode}
            </p>
          </section>
        )}
        {error && (
          <p role="alert" className="mt-3 rounded-sm border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" variant="brand" className="mt-5 h-12 w-full text-sm" disabled={!area || blocked.length > 0 || pending}>
          <Lock data-icon="inline-start" /> {pending ? "Starting payment…" : `Pay ${formatNaira(totals.total)} with Paystack`}
        </Button>
        <p className="mt-3 text-center text-xs text-muted-foreground">Test mode: payments aren&apos;t live yet, so no real money is taken.</p>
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
