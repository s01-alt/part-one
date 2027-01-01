import { PageHeader } from "@/components/app/page-parts";
import { ActionButtons } from "@/components/app/action-buttons";
import { StatusBadge } from "@/components/app/status-badge";
import { resolveReportAction } from "@/lib/admin/actions";
import { requireAdmin } from "@/lib/auth/session";
import { adminListReports } from "@/lib/data/account";
import { formatDate } from "@/lib/format";

const REASON: Record<string, string> = {
  counterfeit: "Counterfeit",
  offensive: "Offensive",
  spam: "Spam",
  misleading: "Misleading",
  other: "Other",
};

export const metadata = { title: "Moderation" };

export default async function ModerationPage() {
  await requireAdmin("admin.moderation.manage");
  const reports = await adminListReports();
  return (
    <>
      <PageHeader title="Moderation" description="Reports on products, reviews and comments." />
      <ul className="flex flex-col gap-4">
        {reports.map((r) => (
          <li key={r.id}>
            <article className="flex flex-col gap-3 rounded-sm bg-card p-5 shadow-sm ring-1 ring-black/5" data-testid="report-card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="rounded-sm bg-secondary px-2 py-0.5 text-xs font-semibold uppercase">{r.targetType}</span>
                  <span className="text-xs font-medium">{REASON[r.reason] ?? r.reason}</span>
                  <span className="text-xs text-muted-foreground">
                    Reported by {r.reporterName} · {formatDate(r.createdAt)}
                  </span>
                </span>
                <StatusBadge status={r.status} />
              </div>
              <p className="font-medium">{r.targetLabel}</p>
              {r.details && <p className="text-sm text-muted-foreground">{r.details}</p>}
              {r.status === "open" && (
                <ActionButtons
                  actions={[
                    { label: "Remove content", variant: "destructive", confirm: "Remove this content? The author is notified.", action: resolveReportAction.bind(null, r.id, "actioned") },
                    { label: "Dismiss", action: resolveReportAction.bind(null, r.id, "dismissed") },
                  ]}
                />
              )}
            </article>
          </li>
        ))}
      </ul>
    </>
  );
}
