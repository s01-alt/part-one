"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormMessage } from "@/components/app/action-buttons";
import { STYLE_LABELS, formatDate } from "@/lib/format";
import { submitApplicationAction } from "@/lib/seller/actions";
import { LAGOS_AREAS, STYLE_TAGS } from "@/lib/types";

const STATUS_TEXT: Record<string, string> = {
  pending: "Pending",
  under_review: "Under review",
  approved: "Approved",
  rejected: "Not approved",
};

/** Brand application, saved by submitApplicationAction. Bank details are collected after approval. */
export function SellerApplicationForm({
  contactName,
  email,
  application,
}: {
  contactName: string;
  email: string;
  application: { brandName: string; submittedAt: string; status: string; note?: string | null } | null;
}) {
  const [state, action, pending] = useActionState(submitApplicationAction, null);

  if (application && application.status !== "rejected") {
    return (
      <div className="mt-10 flex flex-col gap-4 rounded-sm bg-card shadow-sm ring-1 ring-black/5 p-8" data-testid="application-status">
        <h2 className="text-xl font-semibold">Application received</h2>
        <p className="text-muted-foreground">
          <strong className="text-foreground">{application.brandName}</strong> · submitted {formatDate(application.submittedAt)}. Status:{" "}
          <strong className="text-foreground">{STATUS_TEXT[application.status] ?? application.status}</strong>. We&apos;ll notify you in
          the app when it moves to review and when we decide.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="mt-10 flex flex-col gap-6">
      {application?.status === "rejected" && (
        <p className="rounded-sm bg-card p-4 text-sm shadow-sm ring-1 ring-black/5">
          Your last application ({application.brandName}) wasn&apos;t approved{application.note ? `: ${application.note}` : "."} You can apply again.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <F id="brandName" label="Brand name" />
        <F id="location" label="Where you are based (area, Lagos)" placeholder="e.g. Yaba" />
        <F id="contactName" label="Your name" defaultValue={contactName} />
        <F id="email" label="Email" type="email" defaultValue={email} />
        <F id="phone" label="Phone" type="tel" placeholder="+234…" />
        <F id="instagram" label="Instagram handle" placeholder="@yourbrand" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="description">About your brand</Label>
        <Textarea id="description" name="description" required rows={4} placeholder="What you make, who it's for, how it's produced." />
      </div>
      <fieldset>
        <legend className="mb-3 text-sm font-medium">Styles you make</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {STYLE_TAGS.map((s) => (
            <label key={s} className="flex items-center gap-2 text-sm">
              <Checkbox name="styles" value={s} /> {STYLE_LABELS[s]}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-3 text-sm font-medium">Lagos areas you deliver to</legend>
        <p className="mb-3 text-xs text-muted-foreground">
          You deliver your own orders. Shoppers outside these areas can&apos;t check out your items.
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {LAGOS_AREAS.map((a) => (
            <label key={a} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="deliveryAreas" value={a} />
              {a}
            </label>
          ))}
        </div>
      </fieldset>
      <F id="catalogueUrl" label="Link to photos of your products" type="url" placeholder="https://…" />
      <label className="flex items-start gap-2 text-sm">
        <Checkbox name="agree" required className="mt-0.5" />
        <span>I confirm the products I list are original designs that I have the right to sell, and I agree to the seller terms.</span>
      </label>
      <FormMessage state={state} />
      <Button type="submit" variant="brand" className="h-12 w-fit px-7 text-sm" disabled={pending}>
        Submit application
      </Button>
    </form>
  );
}

function F({ id, label, ...rest }: { id: string; label: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} required className="h-10" {...rest} />
    </div>
  );
}
