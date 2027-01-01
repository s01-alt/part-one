"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormMessage } from "@/components/app/action-buttons";
import { createPostAction } from "@/lib/seller/actions";

/** New photo post. Every post links to one of the brand's products (D-005). */
export function PostComposer({ products }: { products: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(createPostAction, null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) form.current?.reset();
  }, [state]);

  if (!products.length) return <p className="text-sm text-muted-foreground">Add an active product first: every post links to one.</p>;
  return (
    <form ref={form} action={action} className="grid gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-2">
        <Label htmlFor="post-photo">Photo</Label>
        <input id="post-photo" name="photo" type="file" required accept="image/jpeg,image/png,image/webp" className="text-sm" />
        <span className="text-xs text-muted-foreground">JPEG, PNG or WebP, up to 5 MB. Photos only in version 1.</span>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="post-product">Links to product</Label>
        <select id="post-product" name="productId" required className="h-10 rounded-md border border-input bg-card px-3 text-sm">
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <div className="col-span-full flex flex-col gap-2">
        <Label htmlFor="post-caption">Caption</Label>
        <Textarea id="post-caption" name="caption" required maxLength={500} rows={3} />
      </div>
      <div className="col-span-full flex flex-col gap-3">
        <FormMessage state={state} />
        <Button type="submit" className="h-10 w-fit px-5" disabled={pending}>
          Post
        </Button>
      </div>
    </form>
  );
}
