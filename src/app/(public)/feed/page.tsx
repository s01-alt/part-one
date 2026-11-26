import type { Metadata } from "next";
import { PageHero } from "@/components/site/page-hero";
import Link from "next/link";
import { Repeat2 } from "lucide-react";
import { ProductArt } from "@/components/product/product-art";
import { listRepostFeed } from "@/lib/data/account";
import { formatDate, formatNaira } from "@/lib/format";

export const metadata: Metadata = {
  title: "Community",
  description: "Products the Part One community is reposting right now.",
};

/** Global repost feed (PRD §8). Ordered newest first; ranking can come from the recommendation engine later. */
export default async function FeedPage() {
  const feed = await listRepostFeed();
  return (
    <>
      <PageHero title="Community" description="What people are reposting across Part One." />
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <ol className="flex flex-col gap-6">
          {feed.map((r) => (
            <li key={r.id} className="rounded-sm bg-card shadow-sm ring-1 ring-black/5">
              <div className="flex items-center gap-2 px-4 pt-4 text-sm">
                <Repeat2 className="size-4 text-foreground" aria-hidden />
                <span className="font-medium">{r.userName}</span>
                <span className="text-muted-foreground">reposted · {formatDate(r.createdAt)}</span>
              </div>
              {r.caption && <p className="px-4 pt-2">{r.caption}</p>}
              <Link href={`/products/${r.product.slug}`} className="m-4 flex gap-4 rounded-sm bg-background p-3 ring-1 ring-black/5 hover:ring-foreground/40">
                <ProductArt type={r.product.type} tone={r.product.tone} className="aspect-[4/5] w-24 shrink-0 rounded-sm" />
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold uppercase text-foreground/70">{r.product.brand.name}</span>
                  <span className="font-medium">{r.product.name}</span>
                  <span className="font-bold">{formatNaira(r.product.price)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}
