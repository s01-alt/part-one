import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHero } from "@/components/site/page-hero";

export const metadata: Metadata = {
  title: "Sell",
  description: "Apply to sell your streetwear brand on Part One.",
};

const POINTS = [
  { title: "Your storefront", body: "Logo, banner, story, links and collections on one page." },
  { title: "A simple dashboard", body: "Products, sizes, colours, stock and orders in one place." },
  { title: "Paid after receipt", body: "Your earnings are released once the buyer confirms they received the order. Part One pays out to your bank." },
];

export default function SellPage() {
  return (
    <>
      <PageHero
        title="Sell on Part One"
        description="A marketplace for original Nigerian streetwear brands. We review every application."
      >
        <Button asChild variant="brand" className="h-12 px-7">
          <Link href="/sell/apply">
            Apply to sell <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
        <Button asChild variant="inverse" className="h-12 px-7">
          <Link href="/terms#sellers">Seller terms</Link>
        </Button>
      </PageHero>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-14">
        <dl className="grid gap-4 md:grid-cols-3">
          {POINTS.map((p) => (
            <div key={p.title} className="rounded-sm bg-card p-6 shadow-sm ring-1 ring-black/5">
              <dt className="font-heading text-2xl uppercase leading-none">{p.title}</dt>
              <dd className="mt-3 text-muted-foreground">{p.body}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
