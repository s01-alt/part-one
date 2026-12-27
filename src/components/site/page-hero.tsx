import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Dark title band used at the top of every public page (D-050), in the
 * homepage's style: condensed uppercase title, one plain line under it.
 * No label above the title.
 */
export function PageHero({
  title,
  description,
  children,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Actions (buttons) shown under the description. */
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("bg-ink text-ink-foreground", className)}>
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="font-heading text-5xl uppercase leading-[0.9] sm:text-7xl">{title}</h1>
        {description && <p className="max-w-xl text-base text-ink-foreground/80 sm:text-lg">{description}</p>}
        {children && <div className="mt-2 flex flex-wrap gap-3 sm:gap-4">{children}</div>}
      </div>
    </section>
  );
}

/** Section title with an optional "View all →" link, as on the homepage. */
export function SectionHeader({
  title,
  href,
  linkLabel = "View all",
  className,
}: {
  title: React.ReactNode;
  href?: string;
  linkLabel?: string;
  className?: string;
}) {
  return (
    <div className={cn("mb-6 flex items-center justify-between gap-4", className)}>
      <h2 className="font-heading text-3xl uppercase leading-none sm:text-4xl">{title}</h2>
      {href && (
        <Link
          href={href}
          className="flex shrink-0 items-center gap-1.5 text-xs font-bold uppercase tracking-wide hover:underline"
        >
          {linkLabel} <ArrowRight className="size-4" aria-hidden />
        </Link>
      )}
    </div>
  );
}
