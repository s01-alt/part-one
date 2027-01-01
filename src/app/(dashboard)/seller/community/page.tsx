import Link from "next/link";
import { Panel, PageHeader } from "@/components/app/page-parts";
import { ActionButtons } from "@/components/app/action-buttons";
import { ReviewReply } from "@/components/seller/review-reply";
import { ReportButton } from "@/components/product/viewer-actions";
import { requireSeller } from "@/lib/auth/session";
import { listSellerProductComments, listSellerReviews } from "@/lib/data/account";
import { formatDate } from "@/lib/format";
import { setCommentHiddenAction } from "@/lib/seller/actions";

export const metadata = { title: "Reviews & comments" };

export default async function SellerCommunityPage() {
  const user = await requireSeller();
  const [reviews, comments] = await Promise.all([listSellerReviews(user), listSellerProductComments(user)]);
  return (
    <>
      <PageHeader title="Reviews & comments" description="Reply to reviews (you can't remove them, only report them). Hide comments that break the rules." />
      <div className="flex flex-col gap-6">
        <Panel title={`Reviews (${reviews.length})`}>
          <ul className="flex flex-col divide-y">
            {reviews.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 py-3 text-sm">
                <span>
                  <strong>{"★".repeat(r.rating)}</strong> {r.authorName} on{" "}
                  <Link href={`/products/${r.productSlug}`} className="underline">
                    {r.productName}
                  </Link>{" "}
                  <span className="text-muted-foreground">· {formatDate(r.createdAt)}</span>
                </span>
                <p>{r.body}</p>
                {r.brandReply && <p className="rounded-sm bg-secondary px-3 py-2">Your reply: {r.brandReply}</p>}
                <div className="flex flex-wrap items-center gap-4">
                  <ReviewReply reviewId={r.id} existing={r.brandReply} />
                  <ReportButton targetType="review" targetId={r.id} label="Report review" />
                </div>
              </li>
            ))}
            {!reviews.length && <li className="py-2 text-sm text-muted-foreground">No reviews yet.</li>}
          </ul>
        </Panel>
        <Panel title={`Product comments (${comments.length})`}>
          <ul className="flex flex-col divide-y">
            {comments.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className={c.hidden ? "text-muted-foreground line-through" : ""}>
                  <strong>{c.authorName}</strong> on {c.productName}: {c.body}
                </span>
                <ActionButtons
                  actions={[
                    c.hidden
                      ? { label: "Show", action: setCommentHiddenAction.bind(null, "product", c.id, false) }
                      : { label: "Hide", action: setCommentHiddenAction.bind(null, "product", c.id, true) },
                  ]}
                />
              </li>
            ))}
            {!comments.length && <li className="py-2 text-sm text-muted-foreground">No comments yet.</li>}
          </ul>
        </Panel>
      </div>
    </>
  );
}
