"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormMessage } from "@/components/app/action-buttons";
import { formatNaira } from "@/lib/format";
import { percentDiscount, priceSellerOrder } from "@/lib/money";
import { createReferralLinkAction } from "@/lib/seller/actions";

/**
 * Create a referral link. Before turning it on, the brand sees exactly what it
 * keeps per sale: the discount comes out of the brand's share, and commission is
 * charged on what the buyer actually pays.
 */
export function ReferralForm({
  products,
  maxPercent,
  commissionRate,
}: {
  products: { id: string; name: string; clothingPrice: number; deliveryCost: number }[];
  maxPercent: number;
  commissionRate: number;
}) {
  const [state, action, pending] = useActionState(createReferralLinkAction, null);
  const [percent, setPercent] = useState(Math.min(10, maxPercent));
  const [exampleId, setExampleId] = useState(products[0]?.id ?? "");
  const example = products.find((p) => p.id === exampleId) ?? products[0];

  const line = example ? [{ clothingPrice: example.clothingPrice, deliveryCost: example.deliveryCost, quantity: 1 }] : [];
  const full = priceSellerOrder(line, { commissionRate, vatRate: 0 });
  const withLink = priceSellerOrder(line, { commissionRate, vatRate: 0 }, percentDiscount(full.listedSubtotal, percent));

  return (
    <form action={action} className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="ref-percent">Discount (%)</Label>
          <Input id="ref-percent" name="discountPercent" type="number" min={1} max={maxPercent} step={1} required value={percent} onChange={(e) => setPercent(Number(e.target.value))} className="h-10" />
          <span className="text-xs text-muted-foreground">Up to {maxPercent}%.</span>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="ref-uses">How many purchases</Label>
          <Input id="ref-uses" name="maxUses" type="number" min={1} max={10000} required defaultValue={50} className="h-10" />
          <span className="text-xs text-muted-foreground">Counts paid orders, not clicks.</span>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="ref-code">Code (optional)</Label>
          <Input id="ref-code" name="code" maxLength={20} placeholder="e.g. TOBI10" className="h-10 uppercase" />
        </div>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Which products (none ticked = all your products)</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {products.map((p) => (
            <label key={p.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="productIds" value={p.id} /> {p.name}
            </label>
          ))}
        </div>
      </fieldset>

      {example && (
        <div className="rounded-sm bg-background p-4 text-sm ring-1 ring-black/5" data-testid="referral-preview">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="font-medium">What you keep per sale of</span>
            <select value={exampleId} onChange={(e) => setExampleId(e.target.value)} aria-label="Example product" className="h-8 rounded-md border border-input bg-card px-2">
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <dl className="grid max-w-md grid-cols-[1fr_auto_auto] gap-x-6 gap-y-1">
            <dt />
            <dd className="text-xs text-muted-foreground">Normal</dd>
            <dd className="text-xs text-muted-foreground">With link</dd>
            <dt className="text-muted-foreground">Buyer pays (before VAT)</dt>
            <dd>{formatNaira(full.buyerPays)}</dd>
            <dd>{formatNaira(withLink.buyerPays)}</dd>
            <dt className="text-muted-foreground">Part One commission ({+(commissionRate * 100).toFixed(2)}%)</dt>
            <dd>−{formatNaira(full.commission)}</dd>
            <dd>−{formatNaira(withLink.commission)}</dd>
            <dt className="font-semibold">You get</dt>
            <dd className="font-semibold">{formatNaira(full.brandGets)}</dd>
            <dd className="font-semibold" data-testid="referral-brand-gets">
              {formatNaira(withLink.brandGets)}
            </dd>
          </dl>
          <p className="mt-2 text-xs text-muted-foreground">Delivery ({formatNaira(example.deliveryCost)}) is inside these amounts and still yours to pay.</p>
        </div>
      )}

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="confirm" required className="mt-1" />
        <span>I&apos;ve seen what I keep per sale with this discount.</span>
      </label>
      <FormMessage state={state} />
      <Button type="submit" className="h-10 w-fit px-5" disabled={pending || !products.length}>
        Create link
      </Button>
    </form>
  );
}
