"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Bookmark, Heart, MessageCircle, Repeat2, Share2 } from "lucide-react";
import { formatCount } from "@/lib/format";
import { shareProductAction, toggleProductAction } from "@/lib/social/actions";
import type { SocialCounts } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface ViewerState {
  liked: boolean;
  saved: boolean;
  reposted: boolean;
}

/**
 * Like / save / repost / share. State lives on the server; `viewer` is null
 * when signed out, and tapping an action then goes to sign-in.
 */
export function SocialBar({
  productId,
  counts,
  productName,
  viewer,
}: {
  productId: string;
  counts: SocialCounts;
  productName: string;
  viewer: ViewerState | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<ViewerState>(viewer ?? { liked: false, saved: false, reposted: false });
  const [live, setLive] = useState({ likes: counts.likes, saves: counts.saves, reposts: counts.reposts, shares: counts.shares });
  const [copied, setCopied] = useState(false);
  const [, startTransition] = useTransition();

  function toggle(kind: "like" | "save" | "repost") {
    if (!viewer) {
      router.push(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    const field = kind === "like" ? "liked" : kind === "save" ? "saved" : "reposted";
    const countKey = kind === "like" ? "likes" : kind === "save" ? "saves" : "reposts";
    const wasOn = state[field];
    setState((s) => ({ ...s, [field]: !wasOn }));
    setLive((c) => ({ ...c, [countKey]: c[countKey] + (wasOn ? -1 : 1) }));
    startTransition(async () => {
      const res = await toggleProductAction(kind, productId);
      if (res.ok) {
        setState((s) => ({ ...s, [field]: res.on }));
        setLive((c) => ({ ...c, [countKey]: res.count }));
      } else {
        setState((s) => ({ ...s, [field]: wasOn }));
        setLive((c) => ({ ...c, [countKey]: c[countKey] + (wasOn ? 1 : -1) }));
      }
    });
  }

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: productName, url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
      setLive((c) => ({ ...c, shares: c.shares + 1 }));
      void shareProductAction(productId);
    } catch {
      // user cancelled the share sheet
    }
  }

  const items = [
    { key: "like", label: state.liked ? "Liked" : "Like", icon: Heart, on: state.liked, count: live.likes, onClick: () => toggle("like") },
    { key: "save", label: state.saved ? "Saved" : "Save", icon: Bookmark, on: state.saved, count: live.saves, onClick: () => toggle("save") },
    { key: "repost", label: state.reposted ? "Reposted" : "Repost", icon: Repeat2, on: state.reposted, count: live.reposts, onClick: () => toggle("repost") },
    { key: "share", label: copied ? "Link copied" : "Share", icon: Share2, on: false, count: live.shares, onClick: share },
  ];

  return (
    <div className="flex flex-wrap items-center gap-2">
      {items.map(({ key, label, icon: Icon, on, count, onClick }) => (
        <button
          key={key}
          type="button"
          onClick={onClick}
          aria-pressed={key === "share" ? undefined : on}
          className={cn(
            "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors hover:border-foreground",
            on && "border-foreground bg-foreground text-background",
          )}
        >
          <Icon className={cn("size-4", on && "fill-current")} aria-hidden />
          <span>{label}</span>
          <span className={cn("text-xs", on ? "text-background/70" : "text-muted-foreground")}>{formatCount(count)}</span>
        </button>
      ))}
      <a href="#comments" className="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm hover:border-foreground">
        <MessageCircle className="size-4" aria-hidden />
        Comments <span className="text-xs text-muted-foreground">{formatCount(counts.comments)}</span>
      </a>
    </div>
  );
}
