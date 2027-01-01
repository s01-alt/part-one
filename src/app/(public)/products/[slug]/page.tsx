import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BadgeCheck, Flag } from "lucide-react";
import { CommentComposer, ReportButton, SignInToComment } from "@/components/product/viewer-actions";
import { getCurrentUser } from "@/lib/auth/session";
import { getViewerProductState } from "@/lib/data/account";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { DeliveryCheck } from "@/components/product/delivery-check";
import { AddToCart } from "@/components/product/add-to-cart";
import { ProductGrid } from "@/components/product/product-card";
import { ProductGallery } from "@/components/product/product-gallery";
import { RatingStars } from "@/components/product/rating-stars";
import { SocialBar } from "@/components/product/social-bar";
import {
  getBrand,
  getProduct,
  listComments,
  listProductSlugs,
  listRelatedProducts,
  listReviews,
} from "@/lib/data/catalog";
import { STYLE_LABELS, TYPE_LABELS, formatDate } from "@/lib/format";

export async function generateStaticParams() {
  return (await listProductSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/products/[slug]">): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  if (!product) return { title: "Product not found" };
  return { title: `${product.name} — ${product.brand.name}`, description: product.description };
}

/** The URL is read inside Suspense so navigation can show the placeholder at once (instant navigation). */
export default function ProductPage({ params }: PageProps<"/products/[slug]">) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-10 sm:px-6"><div className="h-[70vh] animate-pulse rounded-sm bg-muted" /></div>}>
      <ProductPageContent params={params} />
    </Suspense>
  );
}

async function ProductPageContent({ params }: { params: PageProps<"/products/[slug]">["params"] }) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();

  const [brand, related] = await Promise.all([getBrand(product.brand.slug), listRelatedProducts(product)]);
  if (!brand) notFound();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <nav className="mb-6 text-sm text-muted-foreground" aria-label="Breadcrumb">
        <Link href="/shop" className="hover:underline">
          Shop
        </Link>{" "}
        /{" "}
        <Link href={`/shop?type=${product.type}`} className="hover:underline">
          {TYPE_LABELS[product.type]}
        </Link>{" "}
        / <span className="text-foreground">{product.name}</span>
      </nav>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <ProductGallery images={product.images} type={product.type} tone={product.tone} />

        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h1 className="font-heading text-4xl uppercase leading-none sm:text-5xl">{product.name}</h1>
            <Link
              href={`/brands/${brand.slug}`}
              className="flex w-fit items-center gap-1 font-semibold hover:underline"
            >
              {brand.name}
              <BadgeCheck className="size-4 text-muted-foreground" aria-label="Approved brand" />
            </Link>
            <a href="#reviews" className="flex w-fit items-center gap-2 text-sm">
              <RatingStars value={product.ratingAvg} />
              <span className="text-muted-foreground underline-offset-4 hover:underline">
                {product.ratingAvg.toFixed(1)} · {product.ratingCount} reviews
              </span>
            </a>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {product.styles.map((s) => (
                <Link
                  key={s}
                  href={`/shop?style=${s}`}
                  className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium hover:bg-foreground hover:text-background"
                >
                  {STYLE_LABELS[s]}
                </Link>
              ))}
            </div>
          </div>

          <DeliveryCheck brandName={brand.name} deliveryAreas={brand.deliveryAreas} />

          <AddToCart product={product} deliveryAreas={brand.deliveryAreas} />

          <Suspense fallback={<SocialBar productId={product.id} counts={product.counts} productName={product.name} viewer={null} />}>
            <SocialSlot productId={product.id} counts={product.counts} productName={product.name} />
          </Suspense>

          <Accordion type="multiple" defaultValue={["details"]}>
            <AccordionItem value="details">
              <AccordionTrigger>Details</AccordionTrigger>
              <AccordionContent className="flex flex-col gap-3 text-sm">
                <p>{product.description}</p>
                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
                  <dt className="text-muted-foreground">Material</dt>
                  <dd>{product.material}</dd>
                  <dt className="text-muted-foreground">Type</dt>
                  <dd>{TYPE_LABELS[product.type]}</dd>
                  <dt className="text-muted-foreground">Ships from</dt>
                  <dd>{brand.city}</dd>
                  <dt className="text-muted-foreground">Delivers to</dt>
                  <dd>{brand.deliveryAreas.join(", ")}</dd>
                </dl>
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="care">
              <AccordionTrigger>Care</AccordionTrigger>
              <AccordionContent className="text-sm">{product.careInstructions}</AccordionContent>
            </AccordionItem>
            <AccordionItem value="delivery">
              <AccordionTrigger>Delivery & returns</AccordionTrigger>
              <AccordionContent className="flex flex-col gap-2 text-sm">
                <p>
                  {brand.name} delivers this item itself, in Lagos only, to: {brand.deliveryAreas.join(", ")}. Delivery is
                  included in the price. You can follow every status change in your orders, and you confirm when it
                  arrives.
                </p>
                <p>
                  Returns are handled by the brand. If a refund is approved, Part One refunds it to your original
                  payment method. See our{" "}
                  <Link href="/terms#refunds" className="underline">
                    Terms of Use
                  </Link>
                  .
                </p>
              </AccordionContent>
            </AccordionItem>
          </Accordion>

          <Suspense fallback={<ReportSignInLink slug={product.slug} />}>
            <ReportSlot slug={product.slug} productId={product.id} />
          </Suspense>
        </div>
      </div>

      {/* Reviews */}
      <section id="reviews" className="mt-20 scroll-mt-24">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-heading text-3xl uppercase sm:text-4xl">Reviews</h2>
          <p className="text-sm text-muted-foreground">Only customers who received this item can review it.</p>
        </div>
        <Suspense fallback={<div className="h-40 animate-pulse rounded-sm bg-muted" />}>
          <ProductReviews productId={product.id} brandName={brand.name} />
        </Suspense>
      </section>

      {/* Comments */}
      <section id="comments" className="mt-16 scroll-mt-24">
        <h2 className="mb-6 font-heading text-3xl uppercase sm:text-4xl">Comments</h2>
        <div className="flex max-w-2xl flex-col gap-6">
          <Suspense fallback={<SignInToComment next={`/products/${product.slug}#comments`} />}>
            <CommentSlot slug={product.slug} productId={product.id} />
          </Suspense>
          <Suspense fallback={<div className="h-24 animate-pulse rounded-sm bg-muted" />}>
            <ProductComments productId={product.id} />
          </Suspense>
        </div>
      </section>

      {related.length > 0 && (
        <section className="mt-20">
          <h2 className="mb-6 font-heading text-3xl uppercase sm:text-4xl">You might also like</h2>
          <ProductGrid products={related} />
        </section>
      )}
    </div>
  );
}

// Session-dependent parts. They read cookies, so they render inside <Suspense>
// while the rest of the product page stays prerendered.

async function CommentSlot({ slug, productId }: { slug: string; productId: string }) {
  const user = await getCurrentUser();
  return user ? <CommentComposer userName={user.name} productId={productId} /> : <SignInToComment next={`/products/${slug}#comments`} />;
}

async function ReportSlot({ slug, productId }: { slug: string; productId: string }) {
  const user = await getCurrentUser();
  return user ? <ReportButton targetType="product" targetId={productId} /> : <ReportSignInLink slug={slug} />;
}

async function SocialSlot(props: { productId: string; counts: React.ComponentProps<typeof SocialBar>["counts"]; productName: string }) {
  const user = await getCurrentUser();
  const viewer = user ? await getViewerProductState(user.id, props.productId) : null;
  return <SocialBar {...props} viewer={viewer} />;
}

function ReportSignInLink({ slug }: { slug: string }) {
  return (
    <Link
      href={`/login?next=${encodeURIComponent(`/products/${slug}`)}`}
      className="flex w-fit items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground hover:underline"
    >
      <Flag className="size-3.5" aria-hidden /> Report this product
    </Link>
  );
}

async function ProductComments({ productId }: { productId: string }) {
  const comments = await listComments(productId);
  return (
    <ul className="flex flex-col gap-5">
      {comments.map((c) => (
        <li key={c.id} className="flex gap-3" data-testid="product-comment">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold" aria-hidden>
            {c.authorName.slice(0, 1)}
          </span>
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-medium">
              {c.authorName} <span className="font-normal text-muted-foreground">· {formatDate(c.createdAt)}</span>
            </span>
            <p>{c.body}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Reviews and the rating summary, read fresh so a new review or a removal shows at once. */
async function ProductReviews({ productId, brandName }: { productId: string; brandName: string }) {
  const reviews = await listReviews(productId);
  const avg = reviews.length ? reviews.reduce((n, r) => n + r.rating, 0) / reviews.length : 0;
  return (
    <div className="grid gap-8 md:grid-cols-[220px_1fr]">
      <div className="flex flex-col gap-2">
        <span className="font-heading text-6xl">{avg.toFixed(1)}</span>
        <RatingStars value={avg} />
        <span className="text-sm text-muted-foreground">{reviews.length} reviews</span>
      </div>
      <ul className="flex flex-col divide-y">
        {reviews.map((r) => (
          <li key={r.id} className="flex flex-col gap-2 py-5 first:pt-0" data-testid="review">
            <div className="flex flex-wrap items-center gap-3">
              <RatingStars value={r.rating} />
              <span className="text-sm font-medium">{r.authorName}</span>
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <BadgeCheck className="size-3.5" aria-hidden /> Verified purchase · {r.variantLabel}
              </span>
            </div>
            <p>{r.body}</p>
            {r.brandReply && (
              <p className="rounded-sm bg-secondary px-3 py-2 text-sm">
                <span className="font-semibold">{brandName} replied:</span> {r.brandReply}
              </p>
            )}
            <span className="text-xs text-muted-foreground">{formatDate(r.createdAt)}</span>
          </li>
        ))}
        {!reviews.length && <li className="text-sm text-muted-foreground">No reviews yet.</li>}
      </ul>
    </div>
  );
}
