import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Crown,
  Globe2,
  Heart,
  Lock,
  RotateCcw,
  ShieldCheck,
  Truck,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductArt } from "@/components/product/product-art";
import { ProductCard } from "@/components/product/product-card";
import { SectionHeader } from "@/components/site/page-hero";
import { ComingSoon } from "@/components/site/coming-soon";
import { getFacets, listBrandPosts, listBrands, listTrendingProducts } from "@/lib/data/catalog";
import { PostCard } from "@/components/feed/post-card";
import { STYLE_LABELS } from "@/lib/format";
import type { ProductType, StyleTag } from "@/lib/types";
import { cn } from "@/lib/utils";

/* Layout follows docs/design/homepage-inspo.png section for section (D-049):
   dark hero (no label above the title) with trust row → shop by style → dark brand band → trending pieces
   → values + stay-in-the-loop. Photography is placeholder art until real
   campaign images are supplied. Claims are kept to what v1 actually does. */

const HOME_STYLES: StyleTag[] = ["baggy", "y2k", "minimalist", "graphic", "vintage"];

const STYLE_ART: Record<StyleTag, { type: ProductType; tone: string }> = {
  baggy: { type: "hoodie", tone: "#232323" },
  y2k: { type: "t-shirt", tone: "#7E93B5" },
  minimalist: { type: "sweatshirt", tone: "#B49E78" },
  graphic: { type: "t-shirt", tone: "#151515" },
  vintage: { type: "jacket", tone: "#1F4D36" },
  utility: { type: "cargo-pants", tone: "#4F5B3A" },
  athleisure: { type: "sneakers", tone: "#E0612F" },
  luxury: { type: "jacket", tone: "#1F2A44" },
  grunge: { type: "shirt", tone: "#3B3B3B" },
};

/** Hero art before any products are live. */
const HERO_PLACEHOLDER: { id: string; type: ProductType; tone: string }[] = [
  { id: "hero-a", type: "hoodie", tone: "#2A2A2A" },
  { id: "hero-b", type: "t-shirt", tone: "#C9B48E" },
];

const TRUST: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: ShieldCheck, title: "100% authentic", text: "Direct from brands" },
  { icon: Truck, title: "Delivery included", text: "Brands deliver across Lagos" },
  { icon: Lock, title: "Secure payments", text: "Pay safely with Paystack" },
  { icon: RotateCcw, title: "Clear refunds", text: "Returns policy in our terms" },
];

const VALUES: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Globe2, title: "Built for the culture", text: "Nigerian brands. Nigerian stories." },
  { icon: Crown, title: "Support local brands", text: "Your purchase goes to the brand." },
  { icon: Zap, title: "Fresh drops", text: "New pieces as brands release them." },
  { icon: Heart, title: "Join the movement", text: "Like, save and repost what you love." },
];

/** Each brand name gets its own type treatment, like a strip of wordmarks. */
const WORDMARK = [
  "font-heading text-2xl uppercase tracking-wide",
  "font-logo text-2xl italic font-black",
  "text-2xl font-light uppercase tracking-[0.18em]",
  "font-heading text-3xl uppercase italic",
  "text-xl font-semibold uppercase tracking-[0.4em]",
  "font-logo text-2xl font-extrabold uppercase",
  "font-serif text-2xl italic",
  "text-2xl font-bold tracking-tight",
];

export default async function HomePage() {
  const [popular, brands, facets, brandPosts] = await Promise.all([
    listTrendingProducts(10),
    listBrands(),
    getFacets(),
    listBrandPosts(6),
  ]);
  const styleCount = new Map(facets.styles.map((s) => [s.value, s.count]));
  const uniquePieces = popular.filter((p, i) => popular.findIndex((q) => q.type === p.type) === i).slice(0, 2);
  const heroPieces = uniquePieces.length === 2 ? uniquePieces : HERO_PLACEHOLDER;
  const trending = popular.slice(0, 5);

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-ink text-ink-foreground">
        {/* Graffiti-style crown, echoing the inspo's spray-painted mark. */}
        <Crown
          aria-hidden
          strokeWidth={1}
          className="pointer-events-none absolute -right-10 top-6 hidden size-[26rem] sm:block -rotate-12 text-brand/15"
        />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 pb-10 pt-12 sm:px-6 md:pt-16 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pb-12">
          <div className="flex flex-col gap-6">
            <h1 className="font-heading text-6xl uppercase leading-[0.88] sm:text-8xl">
              Discover Nigerian
              <br />
              <span className="text-brand">Streetwear</span>
            </h1>
            <p className="max-w-md text-base text-ink-foreground/85 sm:text-lg">
              Shop the hottest pieces from the best Nigerian brands. Real style. Real culture. Right here.
            </p>
            <div className="flex flex-wrap gap-3 sm:gap-4">
              <Button asChild variant="brand" className="h-12 px-7">
                <Link href="/shop">
                  Shop now <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
              <Button asChild variant="inverse" className="h-12 px-7">
                <Link href="/brands">Explore brands</Link>
              </Button>
            </div>
          </div>

          <div className="relative mx-auto grid w-full max-w-lg grid-cols-2 items-end gap-4 lg:max-w-xl" aria-hidden>
            {heroPieces.map((p, i) => (
              <ProductArt
                key={p.id}
                type={p.type}
                tone={p.tone}
                variant={i}
                className={cn("aspect-[4/5] rounded-sm shadow-2xl", i === 1 && "-mb-6 lg:-mb-10")}
              />
            ))}
          </div>
        </div>

        <ul className="relative mx-auto grid max-w-7xl grid-cols-2 gap-x-4 gap-y-6 px-4 pb-12 pt-6 sm:px-6 lg:grid-cols-4">
          {TRUST.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex items-center gap-3">
              <Icon className="size-8 shrink-0 text-brand" strokeWidth={1.5} aria-hidden />
              <div className="leading-tight">
                <p className="text-sm font-semibold">{title}</p>
                <p className="text-xs text-ink-muted">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Brand posts (D-005): photos from brands, each linking to a product */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-14">
        <SectionHeader title="From the brands" href="/feed" linkLabel="Community" />
        {brandPosts.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {brandPosts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        ) : (
          <ComingSoon
            title="First drops coming soon"
            text="Lagos brands are joining Part One now. Their photo posts will appear here, each linked to the piece so you can shop it."
          />
        )}
      </section>

      {/* Shop by style */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-14">
        <SectionHeader title="Shop by style" href="/shop" linkLabel="View all" />
        <ul className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-5 sm:gap-3 sm:overflow-visible sm:px-0 lg:gap-4">
          {HOME_STYLES.map((s) => (
            <li key={s} className="w-[42%] shrink-0 snap-start sm:w-auto">
              <Link
                href={`/shop?style=${s}`}
                className="group relative block overflow-hidden rounded-sm shadow-sm"
              >
                <ProductArt
                  type={STYLE_ART[s].type}
                  tone={STYLE_ART[s].tone}
                  className="aspect-[7/8] transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3 pt-12 text-white sm:p-4 sm:pt-16">
                  <p className="font-heading text-2xl uppercase leading-none sm:text-3xl">{STYLE_LABELS[s]}</p>
                  <p className="mt-1 text-[11px] font-semibold uppercase tracking-wider">
                    {styleCount.get(s) ? `${styleCount.get(s)} items` : "Coming soon"}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* Trending brands */}
      <section className="bg-ink text-ink-foreground">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <SectionHeader title="Trending brands" href="/brands" linkLabel="View all brands" />
          {brands.length === 0 && (
            <ComingSoon
              dark
              actions={false}
              title="Brands are joining"
              text="Every brand is reviewed before it can sell. Run a Lagos streetwear brand? Apply through Sell on Part One."
            />
          )}
          <ul className="no-scrollbar -mx-4 flex items-center gap-10 overflow-x-auto px-4 py-2 sm:mx-0 sm:flex-wrap sm:justify-between sm:gap-x-12 sm:gap-y-6 sm:overflow-visible sm:px-0">
            {brands.map((b, i) => (
              <li key={b.id} className="shrink-0">
                <Link
                  href={`/brands/${b.slug}`}
                  className={cn(
                    "block whitespace-nowrap text-ink-foreground/90 transition-colors hover:text-brand",
                    WORDMARK[i % WORDMARK.length],
                  )}
                >
                  {b.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Trending pieces */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-14">
        <SectionHeader title="Trending pieces" href="/shop" linkLabel="View all" />
        {trending.length === 0 && (
          <ComingSoon
            actions={false}
            title="Nothing trending yet"
            text="Once brands list their pieces, the most liked and saved ones show up here."
          />
        )}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4">
          {trending.map((p, i) => (
            <div key={p.id} className={cn(i === 4 && "hidden lg:block", i === 3 && "sm:hidden lg:block")}>
              <ProductCard product={p} />
            </div>
          ))}
        </div>
      </section>

      {/* Values + stay in the loop */}
      <section className="bg-ink text-ink-foreground">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.7fr_1fr] lg:gap-0">
          <ul className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-4 lg:pr-10">
            {VALUES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex flex-col gap-3">
                <Icon className="size-7 text-brand" strokeWidth={1.5} aria-hidden />
                <p className="text-sm font-semibold uppercase leading-snug tracking-wide">{title}</p>
                <p className="text-xs text-ink-muted">{text}</p>
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-4 border-ink-border lg:border-l lg:pl-10">
            <h2 className="font-heading text-3xl uppercase leading-none">Stay in the loop</h2>
            <p className="text-sm text-ink-muted">
              Part One opens in Lagos soon. Join the waitlist for early access to the first drops.
            </p>
            <Button asChild variant="brand" className="h-11 w-full text-sm sm:w-fit sm:px-8">
              <Link href="/waitlist">
                <BadgeCheck data-icon="inline-start" /> Join the waitlist
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
