import Link from "next/link";
import { Heart, MessageCircle } from "lucide-react";
import { ProductArt } from "@/components/product/product-art";
import { PostLikeButton } from "@/components/feed/post-like-button";
import { formatCount, formatDate, formatNaira } from "@/lib/format";
import type { BrandPost, ProductWithBrand } from "@/lib/types";

/**
 * A brand's photo post (D-005), in the shared boxed-card style (D-050).
 * Every post links to its product. Shoppers can like, comment, share and save,
 * but never post (D-048).
 *
 * `viewer` undefined → static counts (cached pages); null → signed out; object → signed in.
 */
export function PostCard({ post, viewer }: { post: BrandPost & { product: ProductWithBrand }; viewer?: { liked: boolean } | null }) {
  const { product } = post;
  return (
    <article className="flex flex-col overflow-hidden rounded-sm bg-card shadow-sm ring-1 ring-black/5" data-testid="post-card">
      <header className="flex items-center justify-between gap-2 px-4 py-3 text-sm">
        <Link href={`/brands/${product.brand.slug}`} className="font-semibold hover:underline">
          {product.brand.name}
        </Link>
        <time dateTime={post.createdAt} className="text-xs text-muted-foreground">
          {formatDate(post.createdAt)}
        </time>
      </header>
      <Link href={`/products/${product.slug}`} aria-label={`Shop ${product.name}`}>
        <ProductArt
          type={product.type}
          tone={product.tone}
          label={post.caption}
          src={post.imageUrl ?? product.images[0]?.url}
          className="aspect-square w-full"
        />
      </Link>
      <div className="flex flex-col gap-2 px-4 py-3 text-sm">
        <div className="flex items-center gap-3 text-muted-foreground">
          {viewer === undefined ? (
            <span className="flex items-center gap-1">
              <Heart className="size-4" aria-hidden /> {formatCount(post.likes)}
              <span className="sr-only">likes</span>
            </span>
          ) : (
            <PostLikeButton postId={post.id} count={post.likes} liked={viewer ? viewer.liked : null} />
          )}
          <Link href={`/posts/${post.id}`} className="flex items-center gap-1 hover:text-foreground">
            <MessageCircle className="size-4" aria-hidden /> {formatCount(post.comments)}
            <span className="sr-only">comments</span>
          </Link>
        </div>
        <p>{post.caption}</p>
        <Link
          href={`/products/${product.slug}`}
          className="mt-1 flex items-center justify-between rounded-sm bg-background px-3 py-2 ring-1 ring-black/5 hover:ring-foreground/40"
        >
          <span className="font-medium">{product.name}</span>
          <span className="font-bold">{formatNaira(product.price)}</span>
        </Link>
      </div>
    </article>
  );
}
