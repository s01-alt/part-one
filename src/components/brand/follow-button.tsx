"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatCount } from "@/lib/format";
import { toggleFollowAction } from "@/lib/social/actions";

/** Follow a brand (saved on the server). `following` is null when signed out. */
export function FollowButton({ brandId, followerCount, following }: { brandId: string; followerCount: number; following: boolean | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const [on, setOn] = useState(Boolean(following));
  const [count, setCount] = useState(followerCount);
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex items-center gap-3">
      <Button
        variant={on ? "outline" : "default"}
        className="h-11 px-5"
        aria-pressed={on}
        disabled={pending}
        onClick={() => {
          if (following === null) {
            router.push(`/login?next=${encodeURIComponent(pathname)}`);
            return;
          }
          const was = on;
          setOn(!was);
          setCount((c) => c + (was ? -1 : 1));
          startTransition(async () => {
            const res = await toggleFollowAction(brandId);
            if (res.ok) {
              setOn(res.on);
              setCount(res.count);
            } else {
              setOn(was);
              setCount((c) => c + (was ? 1 : -1));
            }
          });
        }}
      >
        {on ? <Check data-icon="inline-start" /> : <Plus data-icon="inline-start" />}
        {on ? "Following" : "Follow"}
      </Button>
      <span className="text-sm text-muted-foreground">{formatCount(count)} followers</span>
    </div>
  );
}
