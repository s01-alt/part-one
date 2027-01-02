import Link from "next/link";
import { BadgeCheck, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Shown where brands, products or posts will appear, before any are live.
 * Same look as the shop's empty state (dashed box, bold line, plain line under it),
 * with the two actions that matter before launch: join the waitlist, or apply to sell.
 */
export function ComingSoon({
  title,
  text,
  dark = false,
  actions = true,
  className,
}: {
  title: string;
  text: string;
  /** On the ink (dark) bands of the homepage. */
  dark?: boolean;
  /** Show the waitlist and sell buttons. Turn off when another block on the page already has them. */
  actions?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-sm border border-dashed px-6 text-center",
        actions ? "py-12" : "py-8",
        dark ? "border-ink-border" : "border-foreground/20",
        className,
      )}
    >
      <p className="font-heading text-2xl uppercase leading-none sm:text-3xl">{title}</p>
      <p className={cn("max-w-md text-sm", dark ? "text-ink-muted" : "text-muted-foreground")}>{text}</p>
      {actions && (
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          <Button asChild variant="brand" className="h-11 px-6 text-sm">
            <Link href="/waitlist">
              <BadgeCheck data-icon="inline-start" /> Join the waitlist
            </Link>
          </Button>
          <Button asChild variant={dark ? "inverse" : "outline"} className="h-11 px-6 text-sm">
            <Link href="/sell">
              <Store data-icon="inline-start" /> Sell on Part One
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
}
