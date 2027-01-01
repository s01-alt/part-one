"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormMessage } from "@/components/app/action-buttons";
import { recordPayoutAction } from "@/lib/admin/actions";
import { formatNaira } from "@/lib/format";

/** Record a bank transfer already sent to a brand (payouts are manual, D-024). */
export function PayoutForm({ brands }: { brands: { brandId: string; brandName: string; available: number }[] }) {
  const [state, action, pending] = useActionState(recordPayoutAction, null);
  const payable = brands.filter((b) => b.available > 0);
  if (!payable.length) return <p className="text-sm text-muted-foreground">No brand has an available balance yet.</p>;
  return (
    <form action={action} className="grid max-w-3xl gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-2">
        <Label htmlFor="po-brand">Brand</Label>
        <select id="po-brand" name="brandId" required className="h-10 rounded-md border border-input bg-card px-3 text-sm">
          {payable.map((b) => (
            <option key={b.brandId} value={b.brandId}>
              {b.brandName} — {formatNaira(b.available)} available
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="po-amount">Amount sent (₦)</Label>
        <Input id="po-amount" name="amount" type="number" min={1} step="0.01" required className="h-10" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="po-ref">Bank transfer reference</Label>
        <Input id="po-ref" name="reference" required maxLength={80} className="h-10" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="po-note">Note (optional)</Label>
        <Input id="po-note" name="note" maxLength={120} className="h-10" />
      </div>
      <div className="col-span-full flex flex-col gap-3">
        <FormMessage state={state} />
        <Button type="submit" className="h-10 w-fit px-5" disabled={pending}>
          Record payout
        </Button>
      </div>
    </form>
  );
}
