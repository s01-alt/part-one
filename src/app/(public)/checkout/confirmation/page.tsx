import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { OrderConfirmation } from "@/components/cart/order-confirmation";
import { requireUser } from "@/lib/auth/session";
import { getMyOrder } from "@/lib/data/account";
import { db } from "@/lib/db/client";

export const metadata: Metadata = { title: "Order" };

export default function ConfirmationPage({ searchParams }: PageProps<"/checkout/confirmation">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
      <Suspense fallback={<div className="h-64 animate-pulse rounded-sm bg-muted" />}>
        <Confirmation searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Confirmation({ searchParams }: { searchParams: PageProps<"/checkout/confirmation">["searchParams"] }) {
  const { order: orderId } = await searchParams;
  const user = await requireUser("/account/orders");
  const order = typeof orderId === "string" ? await getMyOrder(user, orderId) : null;
  if (!order) {
    return (
      <p>
        We couldn&apos;t find that order. <Link href="/account/orders" className="underline">See your orders</Link>.
      </p>
    );
  }
  const check = await db().phoneVerification.findFirst({ where: { userId: user.id, status: "pending" }, orderBy: { createdAt: "desc" } });
  return <OrderConfirmation order={order} phoneCode={check?.code ?? null} whatsappNumber={process.env.WHATSAPP_NUMBER || null} />;
}
