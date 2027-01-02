import type { Metadata } from "next";
import { PageHero } from "@/components/site/page-hero";
import Link from "next/link";
import { BadgeCheck, Star } from "lucide-react";
import { listBrands } from "@/lib/data/catalog";
import { formatCount } from "@/lib/format";
import { ComingSoon } from "@/components/site/coming-soon";

export const metadata: Metadata = {
  title: "Brands",
  description: "Every approved streetwear brand on Part One.",
};

export default async function BrandsPage() {
  const brands = await listBrands();
  return (
    <>
      <PageHero title="Brands" description="Every brand on Part One is reviewed and approved before it can sell." />
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        {brands.length === 0 && (
          <ComingSoon
            title="The first brands are on their way"
            text="We're reviewing Lagos streetwear brands now. Join the waitlist to hear when they go live, or apply if you run one."
          />
        )}
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {brands.map((b) => (
            <li key={b.id}>
              <Link
                href={`/brands/${b.slug}`}
                className="group flex h-full flex-col overflow-hidden rounded-sm bg-card shadow-sm ring-1 ring-black/5 transition-shadow hover:ring-foreground/40"
              >
                <div className="relative flex h-32 items-end p-5" style={{ backgroundColor: b.tone }}>
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" aria-hidden />
                  <span className="relative flex items-center gap-2 font-heading text-3xl uppercase leading-none text-white">
                    {b.name}
                    <BadgeCheck className="size-5" aria-label="Approved brand" />
                  </span>
                </div>
                <div className="flex flex-1 flex-col gap-2 p-5">
                  <p className="text-sm text-muted-foreground">{b.tagline}</p>
                  <div className="mt-auto flex gap-4 pt-3 text-xs text-muted-foreground">
                    <span>{b.city}</span>
                    <span>{formatCount(b.followerCount)} followers</span>
                    <span className="flex items-center gap-1">
                      <Star className="size-3 fill-current" aria-hidden /> {b.ratingAvg.toFixed(1)}
                    </span>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
