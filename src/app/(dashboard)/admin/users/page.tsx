import type { Metadata } from "next";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Panel, PageHeader } from "@/components/app/page-parts";
import { ActionButtons } from "@/components/app/action-buttons";
import { StatusBadge } from "@/components/app/status-badge";
import { reviewPhoneAction } from "@/lib/admin/actions";
import { formatDate } from "@/lib/format";
import { UserRow } from "@/components/admin/user-row";
import { can } from "@/lib/auth/permissions";
import { requireAdmin } from "@/lib/auth/session";
import { adminListPhoneChecks, adminListUsers } from "@/lib/data/account";

export const metadata: Metadata = { title: "Users" };

export default async function AdminUsersPage() {
  const me = await requireAdmin("admin.users.manage");
  const [users, checks] = await Promise.all([adminListUsers(), adminListPhoneChecks()]);
  const canManageRoles = can(me, "admin.roles.manage");
  return (
    <>
      <PageHeader
        title="Users"
        description="Everyone signs in as a customer (Google or an email code). Brands get seller access when their application is approved; admin access is granted here."
      />
      <div className="rounded-sm bg-card shadow-sm ring-1 ring-black/5">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Access</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => (
              <UserRow key={u.id} user={u} isSelf={u.id === me.id} canManageRoles={canManageRoles} />
            ))}
          </TableBody>
        </Table>
      </div>
      <div className="mt-6">
        <Panel title="Phone checks (WhatsApp)">
          <p className="mb-3 text-sm text-muted-foreground">
            Buyers send the code below on WhatsApp from the number they entered. Verify only when the message came from that number.
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Buyer</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Code</TableHead>
                <TableHead>Asked</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {checks.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>{c.userName}</TableCell>
                  <TableCell>{c.phone}</TableCell>
                  <TableCell className="font-mono">{c.code}</TableCell>
                  <TableCell>{formatDate(c.createdAt)}</TableCell>
                  <TableCell>
                    <StatusBadge status={c.status as "pending"} />
                  </TableCell>
                  <TableCell>
                    {c.status === "pending" && (
                      <ActionButtons
                        actions={[
                          { label: "Verify", variant: "default", action: reviewPhoneAction.bind(null, c.id, "verified") },
                          { label: "Reject", action: reviewPhoneAction.bind(null, c.id, "rejected") },
                        ]}
                      />
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {!checks.length && (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground">
                    No phone checks yet.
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
