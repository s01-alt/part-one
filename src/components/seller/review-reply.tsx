"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { replyToReviewAction } from "@/lib/seller/actions";

/** One public reply per review. Brands can't hide or delete reviews; they can report them. */
export function ReviewReply({ reviewId, existing }: { reviewId: string; existing: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState(existing ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <Button variant="outline" className="h-8 w-fit" onClick={() => setOpen(true)}>
        {existing ? "Edit reply" : "Reply"}
      </Button>
    );
  }
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await replyToReviewAction(reviewId, body);
          if (res.ok) {
            setOpen(false);
            router.refresh();
          } else setError(res.error);
        });
      }}
    >
      <Textarea required maxLength={1000} rows={2} value={body} onChange={(e) => setBody(e.target.value)} aria-label="Your reply" />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" className="h-8" disabled={pending}>
          Post reply
        </Button>
        <Button type="button" variant="ghost" className="h-8" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
