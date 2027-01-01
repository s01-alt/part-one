import { Panel, PageHeader } from "@/components/app/page-parts";
import { StatusBadge } from "@/components/app/status-badge";
import { requireAdmin } from "@/lib/auth/session";
import { adminListWaitlist, adminListWebhookEvents } from "@/lib/data/account";
import { db } from "@/lib/db/client";
import { formatDate } from "@/lib/format";

export const metadata = { title: "System" };

const WEBHOOK_TONE = { processed: "success", failed: "failed", ignored: "inactive", received: "pending" } as const;

/** Webhook log, audit log and waitlist, read from the database. */
export default async function SystemPage() {
  await requireAdmin("admin.system.view");
  const [webhooks, waitlist, auditRows] = await Promise.all([
    adminListWebhookEvents(),
    adminListWaitlist(),
    db().auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  const actorIds = [...new Set(auditRows.map((a) => a.actorId).filter((x): x is string => Boolean(x)))];
  const actors = new Map((await db().user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));

  return (
    <>
      <PageHeader title="System" description="Payment webhooks, the audit log and the waitlist." />
      <div className="flex flex-col gap-6">
        <Panel title="Payment webhooks">
          <ul className="flex flex-col divide-y text-sm">
            {webhooks.map((w) => (
              <li key={w.id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="font-mono text-xs">{w.eventType}</span>
                <span className="font-mono text-xs text-muted-foreground">{w.eventKey}</span>
                <StatusBadge status={WEBHOOK_TONE[w.status as keyof typeof WEBHOOK_TONE] ?? "pending"} />
                {!w.signatureValid && <span className="text-xs font-medium text-destructive">Bad signature — ignored</span>}
                {w.error && <span className="text-xs text-muted-foreground">{w.error}</span>}
                <span className="text-xs text-muted-foreground">{w.provider}</span>
                <span className="ml-auto text-xs text-muted-foreground">{formatDate(w.receivedAt)}</span>
              </li>
            ))}
            {!webhooks.length && <li className="py-2 text-muted-foreground">No webhooks received yet.</li>}
          </ul>
        </Panel>
        <Panel title="Audit log (latest 50)">
          <ul className="flex flex-col divide-y text-sm">
            {auditRows.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="text-xs text-muted-foreground">{formatDate(a.createdAt.toISOString())}</span>
                <span>{a.actorId ? actors.get(a.actorId) ?? a.actorId : "System"}</span>
                <span className="font-mono text-xs">{a.action}</span>
                <span className="text-xs text-muted-foreground">
                  {a.targetType} {a.targetId}
                </span>
              </li>
            ))}
            {!auditRows.length && <li className="py-2 text-muted-foreground">Nothing yet.</li>}
          </ul>
        </Panel>
        <Panel title={`Waitlist (${waitlist.length})`}>
          <ul className="flex flex-col divide-y text-sm">
            {waitlist.map((w) => (
              <li key={w.id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="font-medium">{w.name}</span>
                <span className="text-muted-foreground">{w.email}</span>
                <span className="text-xs">{w.role}</span>
                <span className="text-xs text-muted-foreground">{w.city}</span>
                <span className="ml-auto text-xs text-muted-foreground">{formatDate(w.createdAt)}</span>
              </li>
            ))}
            {!waitlist.length && <li className="py-2 text-muted-foreground">No sign-ups yet.</li>}
          </ul>
        </Panel>
      </div>
    </>
  );
}
