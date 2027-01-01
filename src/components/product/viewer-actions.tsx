"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { commentOnPostAction, commentOnProductAction, reportAction } from "@/lib/social/actions";

/**
 * Signed-in actions on product and post pages. The page itself is prerendered,
 * so the server decides (inside <Suspense>) whether to render these or a sign-in link.
 */
export function CommentComposer({ userName, productId, postId }: { userName: string; productId?: string; postId?: string }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const text = body.trim();
        if (!text) return;
        startTransition(async () => {
          const res = postId ? await commentOnPostAction(postId, text) : await commentOnProductAction(productId!, text);
          if (res.ok) {
            setBody("");
            setError(null);
            router.refresh();
          } else setError(res.error);
        });
      }}
    >
      <label htmlFor="comment-body" className="text-sm font-medium">
        Comment as {userName}
      </label>
      <Textarea
        id="comment-body"
        rows={3}
        maxLength={1000}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Ask about fit, fabric, restocks…"
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" className="h-9 w-fit" disabled={!body.trim() || pending}>
        Post comment
      </Button>
    </form>
  );
}

const REASONS = [
  { value: "counterfeit", label: "Counterfeit or copied design" },
  { value: "misleading", label: "Misleading photos or description" },
  { value: "offensive", label: "Offensive content" },
  { value: "spam", label: "Spam" },
  { value: "other", label: "Something else" },
];

export function ReportButton({
  targetType,
  targetId,
  label = "Report this product",
}: {
  targetType: "product" | "review" | "comment" | "post_comment" | "brand";
  targetId: string;
  label?: string;
}) {
  const [state, setState] = useState<"idle" | "open" | "sent">("idle");
  const [reason, setReason] = useState(REASONS[0].value);
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (state === "sent") {
    return (
      <p role="status" className="text-xs text-muted-foreground">
        Thanks — our team will review this.
      </p>
    );
  }
  if (state === "open") {
    return (
      <form
        className="flex flex-col gap-2 rounded-md border p-3 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () => {
            const res = await reportAction(targetType, targetId, reason, details);
            if (res.ok) setState("sent");
            else setError(res.error);
          });
        }}
      >
        <label htmlFor={`report-reason-${targetId}`} className="font-medium">
          Why are you reporting this?
        </label>
        <select
          id={`report-reason-${targetId}`}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="h-9 rounded-md border border-input bg-transparent px-2"
        >
          {REASONS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
        <Textarea rows={2} maxLength={500} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Anything else we should know? (optional)" aria-label="Details" />
        {error && <p className="text-destructive">{error}</p>}
        <div className="flex gap-2">
          <Button type="submit" className="h-8" disabled={pending}>
            Send report
          </Button>
          <Button type="button" variant="ghost" className="h-8" onClick={() => setState("idle")}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }
  return (
    <button
      type="button"
      onClick={() => setState("open")}
      className="flex w-fit items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground hover:underline"
    >
      <Flag className="size-3.5" aria-hidden /> {label}
    </button>
  );
}

export function SignInToComment({ next }: { next: string }) {
  return (
    <div className="rounded-md border border-dashed p-4 text-sm">
      <Link href={`/login?next=${encodeURIComponent(next)}`} className="font-medium underline underline-offset-4">
        Sign in
      </Link>{" "}
      to join the conversation.
    </div>
  );
}
