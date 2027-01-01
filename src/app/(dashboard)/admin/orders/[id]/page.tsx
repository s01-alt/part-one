import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Panel, PageHeader } from "@/components/app/page-parts";
import { ActionButtons } from "@/components/app/action-buttons";
import { confirmPaymentAction, refundSellerOrderAction } from "@/lib/admin/actions";
import { StatusBadge } from "@/components/app/status-badge";
import { StatusTimeline } from "@/components/account/status-timeline";
import { can } from "@/lib/auth/permissions";
import { requireAdmin } from "@/lib/auth/session";
import { adminGetOrder } from "@/lib/data/account";
import { formatDate, formatNaira } from "@/lib/format";

export async function generateMetadata({ params }: PageProps<"/admin/orders/[id]">): Promise<Metadata> {
  const { id } = await params;
  return { title: `Order #${id.replace("ord_", "").replace("_", "-")}` };
}

export default async function AdminOrderPage({ params }: PageProps<"/admin/orders/[id]">) {
  const { id } = await params;
  const user = await requireAdmin("admin.orders.manage");
  const order = await adminGetOrder(id);
  if (!order) notFound();
  const canRefund = can(user, "admin.refunds.issue");

  return (
    <>
      <PageHeader
        title={`Order #${order.number}`}
        description={`${order.customerName} · ${formatDate(order.createdAt)} · Paystack ref ${order.paymentReference}`}
      />
      <div className="flex flex-col gap-6">
        <Panel title="Payment" actions={<StatusBadge status={order.paymentStatus} />}>
          {order.paymentStatus === "pending" ? (
            <div className="flex flex-col gap-3 text-sm">
              <p>
                Waiting for the Paystack webhook. Confirm by hand only after you have seen the money in the Paystack
                dashboard for reference <span className="font-mono">{order.paymentReference}</span>.
              </p>
              {user.adminRole === "founder" && (
                <ActionButtons
                  size="md"
                  actions={[
                    {
                      label: "Confirm payment received",
                      variant: "default",
                      confirm: `Mark order #${order.number} as paid? Only do this if Paystack shows the money.`,
                      action: confirmPaymentAction.bind(null, order.paymentReference),
                    },
                  ]}
                />
              )}
            </div>
          ) : (
            <p className="text-sm">
              {order.paymentStatus === "success" ? `Paid${order.paidAt ? ` ${formatDate(order.paidAt)}` : ""}` : order.paymentStatus} · reference{" "}
              <span className="font-mono">{order.paymentReference}</span>
            </p>
          )}
        </Panel>
        {order.sellerOrders.map((so) => {
          const refundable = order.paymentStatus === "success" && ["delivered", "returned", "shipped", "processing", "paid"].includes(so.status);
          return (
            <Panel key={so.id} title={`${so.number} · ${so.brandName}`} actions={<StatusBadge status={so.status} />}>
              <div className="flex flex-col gap-4">
                <StatusTimeline history={so.history} />
                <dl className="grid max-w-md grid-cols-[1fr_auto] gap-y-1 text-sm">
                  <dt className="text-muted-foreground">Buyer paid (delivery included)</dt>
                  <dd>{formatNaira(so.buyerPays)}</dd>
                  <dt className="text-muted-foreground">Delivery inside that</dt>
                  <dd>{formatNaira(so.deliveryIncluded)}</dd>
                  <dt className="text-muted-foreground">VAT</dt>
                  <dd>{formatNaira(so.vat)}</dd>
                  <dt className="text-muted-foreground">Commission ({(so.commissionRate * 100).toFixed(0)}%)</dt>
                  <dd>{formatNaira(so.commission)}</dd>
                  <dt className="text-muted-foreground">Brand gets</dt>
                  <dd>{formatNaira(so.brandGets)}</dd>
                  <dt className="text-muted-foreground">Buyer confirmed receipt</dt>
                  <dd>{so.receivedAt ? formatDate(so.receivedAt) : "Not yet"}</dd>
                  <dt className="font-medium">Charged to buyer</dt>
                  <dd className="font-medium">{formatNaira(so.total)}</dd>
                </dl>
                {canRefund && refundable && (
                  <ActionButtons
                    size="md"
                    actions={[
                      {
                        label: `Record refund of ${formatNaira(so.total)}`,
                        variant: "destructive",
                        confirm: `Record a full refund for ${so.number}? Send the money back by hand (Paystack dashboard) — payments aren't automated yet. Refund rules with delivery in the price are still open (D-018, D-019).`,
                        action: refundSellerOrderAction.bind(null, order.id, so.id),
                      },
                    ]}
                  />
                )}
              </div>
            </Panel>
          );
        })}
      </div>
    </>
  );
}
