import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Panel, PageHeader } from "@/components/app/page-parts";
import { ProductArt } from "@/components/product/product-art";
import { StatusTimeline } from "@/components/account/status-timeline";
import { OrderStatusControl } from "@/components/seller/order-status-control";
import { requireSeller } from "@/lib/auth/session";
import { getSellerOrder } from "@/lib/data/account";
import { formatDate, formatNaira } from "@/lib/format";

export async function generateMetadata({ params }: PageProps<"/seller/orders/[id]">): Promise<Metadata> {
  const { id } = await params;
  return { title: `Order ${id.slice(-6)}` };
}

export default async function SellerOrderPage({ params }: PageProps<"/seller/orders/[id]">) {
  const { id } = await params;
  const user = await requireSeller();
  const order = await getSellerOrder(user, id);
  if (!order) notFound();
  const a = order.shippingAddress;

  return (
    <>
      <PageHeader title={`Order #${order.number}`} description={`Placed ${formatDate(order.createdAt)}`} />
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-6">
          <Panel title="Progress">
            <StatusTimeline history={order.history} />
          </Panel>
          <Panel title="Items to pack">
            <ul className="flex flex-col gap-3">
              {order.lines.map((l) => (
                <li key={l.id} className="flex items-center gap-3">
                  <ProductArt type={l.productType} tone={l.tone} className="aspect-[4/5] w-14 rounded-md" />
                  <div className="flex flex-1 flex-col text-sm">
                    <span className="font-medium">{l.productName}</span>
                    <span className="text-muted-foreground">{l.variantLabel}</span>
                  </div>
                  <span className="text-sm font-semibold">× {l.quantity}</span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Money">
            <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-sm">
              <dt className="text-muted-foreground">Buyer paid (delivery included)</dt>
              <dd>{formatNaira(order.buyerPays)}</dd>
              {order.discount > 0 && (
                <>
                  <dt className="text-muted-foreground">Referral discount</dt>
                  <dd>−{formatNaira(order.discount)}</dd>
                </>
              )}
              <dt className="text-muted-foreground">Part One commission ({(order.commissionRate * 100).toFixed(0)}%)</dt>
              <dd>−{formatNaira(order.commission)}</dd>
              <dt className="mt-2 border-t pt-2 font-semibold">You get</dt>
              <dd className="mt-2 border-t pt-2 font-semibold">{formatNaira(order.brandGets)}</dd>
              <dt className="text-muted-foreground">Delivery cost inside that</dt>
              <dd>{formatNaira(order.deliveryIncluded)}</dd>
            </dl>
            <p className="mt-3 text-xs text-muted-foreground">
              {order.vat > 0 ? `VAT (${formatNaira(order.vat)}) is collected and remitted by Part One. ` : ""}Your money is released after the
              buyer confirms receipt{order.receivedAt ? " — they confirmed." : "."}
            </p>
          </Panel>
        </div>
        <div className="flex flex-col gap-6">
          <Panel title="Update status">
            <OrderStatusControl sellerOrderId={order.id} status={order.status} received={Boolean(order.receivedAt)} />
          </Panel>
          <Panel title="Ship to">
            <p className="text-sm">
              {a.fullName}
              <br />
              {a.line1}
              <br />
              {a.line2 && (
                <>
                  {a.line2}
                  <br />
                </>
              )}
              {a.city}, {a.area}, {a.state}
              <br />
              <span data-testid="buyer-phone">{a.phone}</span>{" "}
              <span className="text-xs text-muted-foreground">({order.phoneVerified ? "verified" : "not yet verified"})</span>
            </p>
            <p className="mt-3 text-xs text-muted-foreground">Use these details only to deliver this order.</p>
          </Panel>
        </div>
      </div>
    </>
  );
}
