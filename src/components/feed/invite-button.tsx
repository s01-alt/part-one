"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * "Invite friends" (D-055): shares a link to Part One, like a repost shares a
 * product. Uses the phone's share sheet when there is one, otherwise copies the
 * link. The link carries no personal data; tracking who invited whom needs the backend.
 */
export function InviteButton({ className }: { className?: string }) {
  const [copied, setCopied] = useState(false);

  async function invite() {
    const url = window.location.origin;
    const text = "Shop Lagos streetwear brands with me on Part One.";
    try {
      if (navigator.share) {
        await navigator.share({ title: "Part One", text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Share sheet closed or clipboard blocked — nothing to do.
    }
  }

  return (
    <Button type="button" variant="outline" className={className} onClick={invite}>
      <UserPlus data-icon="inline-start" /> {copied ? "Link copied" : "Invite friends"}
    </Button>
  );
}
