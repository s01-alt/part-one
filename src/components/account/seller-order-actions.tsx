"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatNaira } from "@/lib/format";
import { cancelSellerOrderAction, createReviewAction } from "@/lib/orders/actions";
import type { Kobo, SellerOrderStatus } from "@/lib/types";

/**
 * Customer actions on one seller order.
 *  - Cancel: only before it ships. Stock goes back; Part One refunds by hand until payments are live.
 *  - Review: only for delivered items, once per item.
 */
export function SellerOrderActions({
  orderId,
  sellerOrderId,
  status,
  lines,
  reviewableLineIds,
  refundAmount,
}: {
  orderId: string;
  sellerOrderId: string;
  status: SellerOrderStatus;
  lines: { id: string; productName: string }[];
  reviewableLineIds: string[];
  refundAmount: Kobo;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "cancel" | { review: string }>("idle");
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const canCancel = status === "paid" || status === "processing";
  const reviewable = lines.filter((l) => reviewableLineIds.includes(l.id));

  const done = (res: { ok: boolean; message?: string; error?: string }) => {
    setMessage({ ok: res.ok, text: res.ok ? res.message ?? "Done" : res.error ?? "Something went wrong" });
    if (res.ok) {
      setMode("idle");
      setBody("");
      router.refresh();
    }
  };

  if (mode === "cancel") {
    return (
      <div className="flex flex-col gap-3 rounded-md border p-4">
        <p className="text-sm">
          Cancel this part of your order? You&apos;ll get {formatNaira(refundAmount)} back, including delivery, to your original payment method.
        </p>
        <div className="flex gap-2">
          <Button variant="destructive" className="h-9" disabled={pending} onClick={() => startTransition(async () => done(await cancelSellerOrderAction(orderId, sellerOrderId)))}>
            Yes, cancel
          </Button>
          <Button variant="outline" className="h-9" onClick={() => setMode("idle")}>
            Keep order
          </Button>
        </div>
      </div>
    );
  }

  if (typeof mode === "object") {
    const line = lines.find((l) => l.id === mode.review)!;
    return (
      <form
        className="flex flex-col gap-3 rounded-md border p-4"
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () => done(await createReviewAction(orderId, line.id, rating, body)));
        }}
      >
        <p className="text-sm font-medium">Review {line.productName}</p>
        <div className="flex gap-1" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} stars`}
              onClick={() => setRating(n)}
              className={n <= rating ? "text-xl text-foreground" : "text-xl text-muted-foreground/40"}
            >
              ★
            </button>
          ))}
        </div>
        <Textarea required rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="How's the fit, fabric and quality?" aria-label="Review" />
        <div className="flex gap-2">
          <Button type="submit" className="h-9 w-fit" disabled={pending}>
            Post review
          </Button>
          <Button type="button" variant="ghost" className="h-9" onClick={() => setMode("idle")}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {(canCancel || reviewable.length > 0) && (
        <div className="flex flex-wrap gap-2">
          {canCancel && (
            <Button variant="outline" className="h-9" onClick={() => setMode("cancel")}>
              Cancel this part
            </Button>
          )}
          {reviewable.map((l) => (
            <Button key={l.id} variant="outline" className="h-9" onClick={() => setMode({ review: l.id })}>
              Review {reviewable.length > 1 ? l.productName : "this item"}
            </Button>
          ))}
        </div>
      )}
      {message && (
        <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-sm font-medium" : "text-sm text-destructive"}>
          {message.text}
        </p>
      )}
    </div>
  );
}
