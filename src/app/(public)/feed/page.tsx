import type { Metadata } from "next";
import { PageHero } from "@/components/site/page-hero";
import Link from "next/link";
import { Suspense } from "react";
import { ComingSoon } from "@/components/site/coming-soon";
import { Repeat2 } from "lucide-react";
import { PostCard } from "@/components/feed/post-card";
import { getCurrentUser } from "@/lib/auth/session";
import { likedPostIds, listMyFollowedBrandIds } from "@/lib/data/account";
import { listFollowingPosts } from "@/lib/data/catalog";
import { ProductArt } from "@/components/product/product-art";
import { InviteButton } from "@/components/feed/invite-button";
import { listRepostFeed } from "@/lib/data/account";
import { formatDate, formatNaira } from "@/lib/format";

export const metadata: Metadata = {
  title: "Community",
  description: "Reposts of the most popular products on Part One.",
};

/** Posts from followed brands (signed in), then the global repost feed ranked by popularity (D-051). */
export default function FeedPage() {
  return (
    <>
      <PageHero title="Community" description="Posts from brands you follow, and reposts of the most popular products." />
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <Suspense fallback={null}>
          <FollowingPosts />
        </Suspense>
        <Suspense fallback={<div className="h-96 animate-pulse rounded-sm bg-muted" />}>
          <Reposts />
        </Suspense>
      </div>
    </>
  );
}

async function FollowingPosts() {
  const user = await getCurrentUser();
  if (!user) return null;
  const brandIds = await listMyFollowedBrandIds(user.id);
  const posts = await listFollowingPosts(brandIds);
  const liked = await likedPostIds(user.id, posts.map((p) => p.id));
  return (
    <section className="mb-10" aria-labelledby="following-heading">
      <h2 id="following-heading" className="mb-4 font-heading text-3xl uppercase">
        From brands you follow
      </h2>
      {posts.length ? (
        <div className="flex flex-col gap-6">
          {posts.map((post) => (
            <PostCard key={post.id} post={post} viewer={{ liked: liked.includes(post.id) }} />
          ))}
        </div>
      ) : (
        <p className="rounded-sm bg-card p-4 text-sm shadow-sm ring-1 ring-black/5">
          Follow brands to see their new photo posts here.{" "}
          <Link href="/brands" className="underline">
            Find brands
          </Link>
        </p>
      )}
    </section>
  );
}

async function Reposts() {
  const feed = await listRepostFeed();
  if (feed.length === 0) {
    return (
      <ComingSoon
        title="The community starts with the first drop"
        text="When brands list their pieces, reposts from shoppers show up here. Join the waitlist to be first in."
      />
    );
  }
  return (
    <>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-sm bg-card p-4 shadow-sm ring-1 ring-black/5">
          <p className="text-sm">Repost what you love, and bring your friends along.</p>
          <InviteButton className="h-10 px-4 text-sm" />
        </div>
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
                <ProductArt type={r.product.type} tone={r.product.tone} src={r.product.images[0]?.url} className="aspect-[4/5] w-24 shrink-0 rounded-sm" />
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold uppercase text-foreground/70">{r.product.brand.name}</span>
                  <span className="font-medium">{r.product.name}</span>
                  <span className="font-bold">{formatNaira(r.product.price)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ol>
    </>
  );
}
