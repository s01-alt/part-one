import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db/client";
import { formatNaira } from "@/lib/format";
import { fakePaymentsAllowed } from "@/lib/payments";
import { fakeSecret } from "@/lib/payments/fake";
import { hmacSha512 } from "@/lib/payments/signature";

export const metadata: Metadata = { title: "Test payment", robots: { index: false } };

export async function generateStaticParams() {
  return [{ reference: "__placeholder__" }];
}

/**
 * Stand-in for Paystack's hosted payment page (development and tests only).
 * "Pay" sends a signed charge.success webhook to our real webhook route, so
 * the order is marked paid by exactly the same code as with Paystack.
 */
export default function FakePayPage({ params }: PageProps<"/dev/pay/[reference]">) {
  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 px-4 py-16">
      <Suspense fallback={<div className="h-64 animate-pulse rounded-sm bg-muted" />}>
        <FakePay params={params} />
      </Suspense>
    </div>
  );
}

async function sendWebhook(reference: string, event: "charge.success" | "charge.failed", amount: number) {
  const body = JSON.stringify({ event, data: { reference, amount, currency: "NGN", status: event === "charge.success" ? "success" : "failed" } });
  const base = process.env.APP_URL || "http://localhost:3000";
  const res = await fetch(new URL("/api/webhooks/fake", base), {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-paystack-signature": hmacSha512(fakeSecret(), body) },
    body,
  });
  if (!res.ok) throw new Error(`Webhook failed: ${res.status} ${await res.text()}`);
}

async function FakePay({ params }: { params: PageProps<"/dev/pay/[reference]">["params"] }) {
  if (!fakePaymentsAllowed()) notFound();
  const { reference } = await params;
  const payment = await db().payment.findUnique({ where: { reference }, include: { order: { select: { id: true, number: true } } } });
  if (!payment || payment.provider !== "fake") notFound();

  async function pay() {
    "use server";
    if (!fakePaymentsAllowed() || !payment) notFound();
    await sendWebhook(payment.reference, "charge.success", payment.amount);
    redirect(`/checkout/confirmation?order=${payment.orderId}`);
  }
  async function decline() {
    "use server";
    if (!fakePaymentsAllowed() || !payment) notFound();
    await sendWebhook(payment.reference, "charge.failed", payment.amount);
    redirect(`/checkout/confirmation?order=${payment.orderId}`);
  }

  return (
    <div className="flex flex-col gap-5 rounded-sm bg-card p-6 shadow-sm ring-1 ring-black/5">
      <p className="rounded-sm bg-muted px-3 py-2 text-xs font-semibold uppercase">Test payment — no real money</p>
      <h1 className="font-heading text-4xl uppercase">Pay {formatNaira(payment.amount)}</h1>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Order</dt>
        <dd>#{payment.order.number}</dd>
        <dt className="text-muted-foreground">Reference</dt>
        <dd className="font-mono text-xs">{payment.reference}</dd>
        <dt className="text-muted-foreground">Status</dt>
        <dd>{payment.status}</dd>
      </dl>
      {payment.status === "initialized" ? (
        <div className="flex gap-3">
          <form action={pay}>
            <Button type="submit" variant="brand" className="h-11 px-6">
              Pay (test)
            </Button>
          </form>
          <form action={decline}>
            <Button type="submit" variant="outline" className="h-11 px-6">
              Decline
            </Button>
          </form>
        </div>
      ) : (
        <p className="text-sm">This payment is {payment.status}.</p>
      )}
      <p className="text-xs text-muted-foreground">
        Stands in for Paystack&apos;s payment page while PAYMENT_PROVIDER=fake. Paying sends a signed webhook, exactly like Paystack.
      </p>
    </div>
  );
}
