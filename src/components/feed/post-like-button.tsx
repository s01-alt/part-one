"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Heart } from "lucide-react";
import { formatCount } from "@/lib/format";
import { togglePostLikeAction } from "@/lib/social/actions";
import { cn } from "@/lib/utils";

/** Like a brand post. `liked` is null when signed out (tapping goes to sign-in). */
export function PostLikeButton({ postId, count, liked }: { postId: string; count: number; liked: boolean | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const [on, setOn] = useState(Boolean(liked));
  const [n, setN] = useState(count);
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={pending}
      onClick={() => {
        if (liked === null) {
          router.push(`/login?next=${encodeURIComponent(pathname)}`);
          return;
        }
        const was = on;
        setOn(!was);
        setN((x) => x + (was ? -1 : 1));
        startTransition(async () => {
          const res = await togglePostLikeAction(postId);
          if (res.ok) {
            setOn(res.on);
            setN(res.count);
          } else {
            setOn(was);
            setN((x) => x + (was ? 1 : -1));
          }
        });
      }}
      className={cn("flex items-center gap-1 rounded-full px-2 py-1 hover:bg-secondary", on && "text-foreground")}
    >
      <Heart className={cn("size-4", on && "fill-current")} aria-hidden /> {formatCount(n)}
      <span className="sr-only">{on ? "Unlike" : "Like"}</span>
    </button>
  );
}
