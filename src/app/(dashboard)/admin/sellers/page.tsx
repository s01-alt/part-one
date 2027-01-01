import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/app/page-parts";
import { ActionButtons, type ActionButtonSpec } from "@/components/app/action-buttons";
import { reviewApplicationAction, setBrandStatusAction } from "@/lib/admin/actions";
import { StatusBadge } from "@/components/app/status-badge";
import { requireAdmin } from "@/lib/auth/session";
import { adminListApplications, adminListBrands } from "@/lib/data/account";
import { STYLE_LABELS, formatDate } from "@/lib/format";

export const metadata = { title: "Sellers" };

export default async function AdminSellersPage() {
  await requireAdmin("admin.sellers.review");
  const [apps, brands] = await Promise.all([adminListApplications(), adminListBrands()]);
  return (
    <>
      <PageHeader title="Sellers" description="Statuses: Pending → Under review → Approved / Rejected. Approved sellers can be suspended." />
      <Tabs defaultValue="applications">
        <TabsList>
          <TabsTrigger value="applications">Applications ({apps.length})</TabsTrigger>
          <TabsTrigger value="brands">Brands ({brands.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="applications" className="flex flex-col gap-4 pt-6">
          {apps.map((a) => (
            <article key={a.id} className="flex flex-col gap-3 rounded-sm bg-card p-5 shadow-sm ring-1 ring-black/5" data-testid="application-card">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">{a.brandName}</h2>
                <StatusBadge status={a.status} />
              </div>
              {(a.status === "pending" || a.status === "under_review") && (
                <ActionButtons actions={applicationActions(a.id, a.brandName, a.status)} />
              )}
              <p className="text-sm">{a.description}</p>
              <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
                <dt className="text-muted-foreground">Contact</dt>
                <dd>
                  {a.contactName} · {a.email} · {a.phone}
                </dd>
                <dt className="text-muted-foreground">Based in</dt>
                <dd>{a.city}</dd>
                <dt className="text-muted-foreground">Delivers to</dt>
                <dd>{a.deliveryAreas.join(", ")}</dd>
                <dt className="text-muted-foreground">Instagram</dt>
                <dd>@{a.instagram}</dd>
                <dt className="text-muted-foreground">Styles</dt>
                <dd>{a.styles.map((s) => STYLE_LABELS[s]).join(", ")}</dd>
                {a.catalogueUrl && (
                  <>
                    <dt className="text-muted-foreground">Photos</dt>
                    <dd>
                      <a href={a.catalogueUrl} target="_blank" rel="noopener noreferrer" className="underline">
                        {a.catalogueUrl}
                      </a>
                    </dd>
                  </>
                )}
                <dt className="text-muted-foreground">Submitted</dt>
                <dd>{formatDate(a.submittedAt)}</dd>
              </dl>
            </article>
          ))}
        </TabsContent>
        <TabsContent value="brands" className="pt-6">
          <div className="rounded-sm bg-card shadow-sm ring-1 ring-black/5">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Brand</TableHead>
                  <TableHead>City</TableHead>
                  <TableHead>Since</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {brands.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell>
                      <Link href={`/brands/${b.slug}`} className="font-medium hover:underline">
                        {b.name}
                      </Link>
                    </TableCell>
                    <TableCell>{b.city}</TableCell>
                    <TableCell>{formatDate(b.createdAt)}</TableCell>
                    <TableCell>
                      <StatusBadge status={b.status} />
                    </TableCell>
                    <TableCell>
                      <ActionButtons
                        actions={
                          b.status === "suspended"
                            ? [{ label: "Reinstate", action: setBrandStatusAction.bind(null, b.id, "approved") }]
                            : [{ label: "Suspend", variant: "destructive", confirm: "Suspend and hide all products?", action: setBrandStatusAction.bind(null, b.id, "suspended") }]
                        }
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>
    </>
  );
}

function applicationActions(id: string, brandName: string, status: string): ActionButtonSpec[] {
  const decide: ActionButtonSpec[] = [
    { label: "Approve", variant: "default", confirm: `Approve ${brandName} and create their storefront?`, action: reviewApplicationAction.bind(null, id, "approved", "") },
    { label: "Reject", variant: "destructive", confirm: "Reject this application?", action: reviewApplicationAction.bind(null, id, "rejected", "") },
  ];
  return status === "pending" ? [{ label: "Start review", action: reviewApplicationAction.bind(null, id, "under_review", "") }, ...decide] : decide;
}
