import { Panel, PageHeader } from "@/components/app/page-parts";
import { ActionButtons } from "@/components/app/action-buttons";
import { StatusBadge } from "@/components/app/status-badge";
import { ReferralForm } from "@/components/seller/referral-form";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireSeller } from "@/lib/auth/session";
import { listSellerProducts, listSellerReferralLinks } from "@/lib/data/account";
import { formatDate } from "@/lib/format";
import { setReferralActiveAction } from "@/lib/seller/actions";
import { getSettings } from "@/lib/server/settings";

export const metadata = { title: "Referral links" };

export default async function SellerReferralsPage() {
  const user = await requireSeller();
  const [links, products, settings] = await Promise.all([listSellerReferralLinks(user), listSellerProducts(user), getSettings()]);
  const base = process.env.APP_URL || "http://localhost:3000";
  return (
    <>
      <PageHeader
        title="Referral links"
        description="Give creators or customers a link with a discount on your products. You fund the discount; Part One's commission is charged on what the buyer pays."
      />
      <div className="flex flex-col gap-6">
        <Panel title="New link">
          <ReferralForm
            products={products.filter((p) => p.status === "active").map((p) => ({ id: p.id, name: p.name, clothingPrice: p.clothingPrice, deliveryCost: p.deliveryCost }))}
            maxPercent={Math.round(settings.maxReferralDiscount * 100)}
            commissionRate={settings.defaultCommissionRate}
          />
        </Panel>
        <Panel title="Your links">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Link</TableHead>
                <TableHead>Discount</TableHead>
                <TableHead>Products</TableHead>
                <TableHead>Used</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {links.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="font-mono text-xs" data-testid="referral-url">
                    {base}/r/{l.code}
                  </TableCell>
                  <TableCell>{l.discountPercent}%</TableCell>
                  <TableCell>{l.productIds.length ? `${l.productIds.length} selected` : "All"}</TableCell>
                  <TableCell data-testid="referral-used">
                    {l.usedCount} / {l.maxUses}
                  </TableCell>
                  <TableCell>{formatDate(l.createdAt)}</TableCell>
                  <TableCell>
                    <StatusBadge status={l.active && l.usedCount < l.maxUses ? "active" : "inactive"} />
                  </TableCell>
                  <TableCell>
                    <ActionButtons
                      actions={[
                        l.active
                          ? { label: "Turn off", action: setReferralActiveAction.bind(null, l.id, false) }
                          : { label: "Turn on", action: setReferralActiveAction.bind(null, l.id, true) },
                      ]}
                    />
                  </TableCell>
                </TableRow>
              ))}
              {!links.length && (
                <TableRow>
                  <TableCell colSpan={7} className="text-muted-foreground">
                    No links yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Panel>
      </div>
    </>
  );
}
