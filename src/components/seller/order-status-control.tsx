"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/app/status-badge";
import { advanceOrderAction } from "@/lib/seller/actions";
import type { SellerOrderStatus } from "@/lib/types";

/** Must match SELLER_TRANSITIONS in lib/orders/service.ts (the server enforces it). */
const NEXT: Partial<Record<SellerOrderStatus, SellerOrderStatus[]>> = {
  paid: ["processing"],
  processing: ["shipped"],
  shipped: ["delivered"],
  delivered: ["returned"],
};

const ACTION_LABEL: Partial<Record<SellerOrderStatus, string>> = {
  processing: "Start processing",
  shipped: "Mark as shipped",
  delivered: "Mark as delivered",
  returned: "Record return",
};

/** Moves a seller order forward. The buyer is notified by the server. */
export function OrderStatusControl({ sellerOrderId, status, received }: { sellerOrderId: string; status: SellerOrderStatus; received: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const next = NEXT[status] ?? [];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 text-sm">
        Current status: <StatusBadge status={status} />
      </div>
      {next.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {next.map((s) => (
            <Button
              key={s}
              variant={s === "returned" ? "outline" : "default"}
              className="h-10"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const res = await advanceOrderAction(sellerOrderId, s);
                  if (res.ok) {
                    setError(null);
                    router.refresh();
                  } else setError(res.error);
                })
              }
            >
              {ACTION_LABEL[s]}
            </Button>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No further updates for this order.</p>
      )}
      {status === "delivered" && (
        <p className="text-xs text-muted-foreground">
          {received ? "The buyer confirmed receipt: your earnings are in your available balance." : "Your earnings move to your available balance when the buyer confirms receipt."}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
