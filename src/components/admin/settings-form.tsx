"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormMessage } from "@/components/app/action-buttons";
import { updateSettingsAction } from "@/lib/admin/actions";

/** Commission, VAT and referral cap. New orders use these; old orders keep their saved rates. */
export function SettingsForm({ commission, vat, maxReferral }: { commission: number; vat: number; maxReferral: number }) {
  const [state, action, pending] = useActionState(updateSettingsAction, null);
  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="grid max-w-2xl gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="commission">Commission on what the buyer pays (%)</Label>
          <Input id="commission" name="commission" type="number" step="0.01" min={0} max={50} defaultValue={commission} className="h-10" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="maxReferral">Max referral discount (%)</Label>
          <Input id="maxReferral" name="maxReferral" type="number" step="0.01" min={0} max={50} defaultValue={maxReferral} className="h-10" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="vat">VAT added at checkout (%)</Label>
          <Input id="vat" name="vat" type="number" step="0.01" min={0} max={30} defaultValue={vat} className="h-10" />
        </div>
      </div>
      <FormMessage state={state} />
      <Button type="submit" className="h-10 w-fit px-5" disabled={pending}>
        Save settings
      </Button>
    </form>
  );
}
