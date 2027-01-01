"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions-result";

export interface ActionButtonSpec {
  label: string;
  /** A bound server action, e.g. approveAction.bind(null, id). */
  action: () => Promise<ActionResult>;
  variant?: "default" | "outline" | "destructive" | "brand";
  /** If set, asks for confirmation first. */
  confirm?: string;
}

/**
 * Buttons that run server actions (each checks permissions and writes the
 * audit log on the server). Shows the result and refreshes the page.
 */
export function ActionButtons({ actions, size = "sm" }: { actions: ActionButtonSpec[]; size?: "sm" | "md" }) {
  const router = useRouter();
  const [pending, setPending] = useState<ActionButtonSpec | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, startTransition] = useTransition();
  const h = size === "sm" ? "h-8" : "h-10";

  const run = (a: ActionButtonSpec) =>
    startTransition(async () => {
      const res = await a.action();
      setPending(null);
      setMessage(res.ok ? { ok: true, text: res.message ?? "Done" } : { ok: false, text: res.error });
      if (res.ok) router.refresh();
    });

  if (pending) {
    return (
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-xs">{pending.confirm}</span>
        <Button variant={pending.variant === "destructive" ? "destructive" : "default"} className={h} disabled={busy} onClick={() => run(pending)}>
          Confirm
        </Button>
        <Button variant="ghost" className={h} disabled={busy} onClick={() => setPending(null)}>
          Cancel
        </Button>
      </span>
    );
  }

  return (
    <span className="flex flex-col gap-1">
      <span className="flex flex-wrap gap-2">
        {actions.map((a) => (
          <Button key={a.label} variant={a.variant ?? "outline"} className={h} disabled={busy} onClick={() => (a.confirm ? setPending(a) : run(a))}>
            {a.label}
          </Button>
        ))}
      </span>
      {message && (
        <span role={message.ok ? "status" : "alert"} className={message.ok ? "text-xs font-medium text-muted-foreground" : "text-xs font-medium text-destructive"}>
          {message.text}
        </span>
      )}
    </span>
  );
}

/** Inline form message for useActionState results. */
export function FormMessage({ state }: { state: ActionResult | null }) {
  if (!state) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={
        state.ok
          ? "rounded-sm bg-card px-3 py-2 text-sm font-medium shadow-sm ring-1 ring-black/5"
          : "rounded-sm border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
      }
    >
      {state.ok ? state.message ?? "Saved" : state.error}
    </p>
  );
}
