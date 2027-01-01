"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatNaira } from "@/lib/format";
import type { MarketplaceOrder } from "@/lib/types";

/**
 * Shows the real order after the payment page. The order is marked paid by the
 * webhook, not by this redirect, so while it's pending this page refreshes
 * itself for a short while.
 */
export function OrderConfirmation({ order, phoneCode, whatsappNumber }: { order: MarketplaceOrder; phoneCode: string | null; whatsappNumber: string | null }) {
  const router = useRouter();
  const [tries, setTries] = useState(0);
  const pending = order.paymentStatus === "pending";

  useEffect(() => {
    if (!pending || tries >= 15) return;
    const t = setTimeout(() => {
      setTries((n) => n + 1);
      router.refresh();
    }, 2000);
    return () => clearTimeout(t);
  }, [pending, tries, router]);

  const paid = order.paymentStatus === "success";
  const failed = order.paymentStatus === "failed";

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        {paid ? <CheckCircle2 className="size-10" aria-hidden /> : failed ? <XCircle className="size-10" aria-hidden /> : <Clock className="size-10" aria-hidden />}
        <h1 className="font-heading text-5xl uppercase leading-none" data-testid="confirmation-heading">
          {paid ? "Order placed" : failed ? "Payment didn't go through" : "Waiting for payment"}
        </h1>
        <p className="text-muted-foreground">
          {paid
            ? `Order #${order.number}. Each brand delivers its part to ${order.shippingAddress.line1}, ${order.shippingAddress.area}. Follow every update in your orders.`
            : failed
              ? "Nothing was charged and the items went back on sale. You can try again from the shop."
              : "We're waiting for Paystack to confirm your payment. This page updates by itself."}
        </p>
      </div>

      {paid && phoneCode && (
        <section className="rounded-sm border-2 border-foreground bg-card p-5" aria-label="Verify your phone">
          <h2 className="font-semibold">One more step: verify your phone on WhatsApp</h2>
          <p className="mt-1 text-sm">
            Send this code on WhatsApp{whatsappNumber ? ` to ${whatsappNumber}` : " to Part One"}. We check it by hand, usually within a day.
          </p>
          <p className="mt-3 font-mono text-2xl font-bold tracking-widest" data-testid="phone-code">
            {phoneCode}
          </p>
        </section>
      )}

      <section className="rounded-sm border bg-card p-5" aria-label="Order summary">
        <ul className="flex flex-col divide-y">
          {order.sellerOrders.map((so) => (
            <li key={so.id} className="flex items-center justify-between gap-4 py-3 first:pt-0">
              <span className="flex flex-col">
                <span className="font-medium">{so.brandName}</span>
                <span className="text-sm text-muted-foreground">
                  {so.lines.reduce((m, l) => m + l.quantity, 0)} item(s) · delivered separately
                </span>
              </span>
              <span>{formatNaira(so.total)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex justify-between border-t pt-3 font-semibold">
          <span>Total</span>
          <span>{formatNaira(order.total)}</span>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-6">
        <Button asChild variant="brand" className="h-12 px-7 text-sm">
          <Link href={`/account/orders/${order.id}`}>View your order</Link>
        </Button>
        <Link href="/shop" className="text-sm font-medium hover:underline">
          Keep shopping
        </Link>
      </div>
    </div>
  );
}
