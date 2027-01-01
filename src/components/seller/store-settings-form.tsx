"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormMessage } from "@/components/app/action-buttons";
import { updateStoreAction } from "@/lib/seller/actions";
import { LAGOS_AREAS, type Brand } from "@/lib/types";

/**
 * Storefront and delivery settings, saved by updateStoreAction.
 * Payout bank details are collected by Part One directly while payouts are
 * manual (see docs/legal-requirements.md).
 */
export function StoreSettingsForm({ brand }: { brand: Brand }) {
  const [state, action, pending] = useActionState(updateStoreAction, null);
  return (
    <form action={action} className="flex flex-col gap-6">
      <section className="flex flex-col gap-4 rounded-sm bg-card shadow-sm ring-1 ring-black/5 p-5">
        <h2 className="font-semibold">Storefront</h2>
        <div className="flex items-center gap-4">
          {brand.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={brand.logoUrl} alt="" className="size-16 rounded-full object-cover" />
          ) : (
            <span className="flex size-16 items-center justify-center rounded-full font-heading text-2xl uppercase" style={{ backgroundColor: brand.tone }} aria-hidden>
              {brand.name.slice(0, 1)}
            </span>
          )}
          <div className="grid gap-2 text-sm">
            <label className="flex items-center gap-2">
              <span className="w-14">Logo</span>
              <input type="file" name="logo" accept="image/jpeg,image/png,image/webp" className="text-xs" />
            </label>
            <label className="flex items-center gap-2">
              <span className="w-14">Banner</span>
              <input type="file" name="banner" accept="image/jpeg,image/png,image/webp" className="text-xs" />
            </label>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <F id="name" label="Brand name" defaultValue={brand.name} />
          <F id="city" label="City" defaultValue={brand.city} />
        </div>
        <F id="tagline" label="Tagline" defaultValue={brand.tagline} />
        <div className="flex flex-col gap-2">
          <Label htmlFor="description">Description</Label>
          <Textarea id="description" name="description" rows={4} defaultValue={brand.description} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <F id="instagram" label="Instagram" defaultValue={brand.socials.instagram} required={false} />
          <F id="tiktok" label="TikTok" defaultValue={brand.socials.tiktok} required={false} />
          <F id="x" label="X" defaultValue={brand.socials.x} required={false} />
          <F id="website" label="Website" defaultValue={brand.socials.website} required={false} />
        </div>
      </section>

      <section className="flex flex-col gap-4 rounded-sm bg-card shadow-sm ring-1 ring-black/5 p-5">
        <h2 className="font-semibold">Delivery</h2>
        <F
          id="defaultDeliveryCost"
          label="Default delivery cost per item (₦)"
          type="number"
          min={0}
          step={100}
          defaultValue={brand.defaultDeliveryCost / 100}
        />
        <p className="text-xs text-muted-foreground">
          Shoppers see one price: clothing plus delivery. You can change the delivery part on each product.
        </p>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">Lagos areas you deliver to</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {LAGOS_AREAS.map((a) => (
              <label key={a} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="deliveryAreas" value={a} defaultChecked={brand.deliveryAreas.includes(a)} />
                {a}
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <section className="flex flex-col gap-2 rounded-sm bg-card shadow-sm ring-1 ring-black/5 p-5">
        <h2 className="font-semibold">Payout bank account</h2>
        <p className="text-sm text-muted-foreground">
          Payouts are sent by Part One by hand for now. Send your bank details to the Part One team; we confirm the
          account name before the first payout.
        </p>
      </section>

      <FormMessage state={state} />
      <Button type="submit" className="h-11 w-fit px-6" disabled={pending}>
        Save settings
      </Button>
    </form>
  );
}

function F({ id, label, required = true, ...rest }: { id: string; label: string; required?: boolean } & React.ComponentProps<typeof Input>) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} required={required} className="h-10" {...rest} />
    </div>
  );
}
