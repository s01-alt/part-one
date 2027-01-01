import Link from "next/link";
import { Panel, PageHeader, EmptyState } from "@/components/app/page-parts";
import { ActionButtons } from "@/components/app/action-buttons";
import { PostComposer } from "@/components/seller/post-composer";
import { requireSeller } from "@/lib/auth/session";
import { listSellerPosts, listSellerProducts } from "@/lib/data/account";
import { formatDate } from "@/lib/format";
import { deletePostAction, setCommentHiddenAction } from "@/lib/seller/actions";

export const metadata = { title: "Posts" };

export default async function SellerPostsPage() {
  const user = await requireSeller();
  const [posts, products] = await Promise.all([listSellerPosts(user), listSellerProducts(user)]);
  return (
    <>
      <PageHeader title="Posts" description="Photo posts show on your brand page and in your followers' feed. Each one links to a product." />
      <div className="flex flex-col gap-6">
        <Panel title="New post">
          <PostComposer products={products.filter((p) => p.status === "active").map((p) => ({ id: p.id, name: p.name }))} />
        </Panel>
        {posts.length === 0 ? (
          <EmptyState title="No posts yet" />
        ) : (
          posts.map((post) => (
            <Panel
              key={post.id}
              title={formatDate(post.createdAt)}
              actions={<ActionButtons actions={[{ label: "Delete", variant: "destructive", confirm: "Delete this post?", action: deletePostAction.bind(null, post.id) }]} />}
            >
              <div className="flex flex-col gap-4 sm:flex-row">
                {post.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={post.imageUrl} alt="" className="aspect-square w-40 rounded-sm object-cover" />
                )}
                <div className="flex flex-1 flex-col gap-2 text-sm">
                  <p>{post.caption}</p>
                  <p className="text-muted-foreground">
                    Links to{" "}
                    <Link href={`/products/${post.productSlug}`} className="underline">
                      {post.productName}
                    </Link>{" "}
                    · {post.likes} likes ·{" "}
                    <Link href={`/posts/${post.id}`} className="underline">
                      view post
                    </Link>
                  </p>
                  {post.comments.length > 0 && (
                    <ul className="mt-2 flex flex-col divide-y rounded-sm ring-1 ring-black/5">
                      {post.comments.map((c) => (
                        <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 p-2" data-testid="seller-post-comment">
                          <span className={c.hidden ? "text-muted-foreground line-through" : ""}>
                            <strong>{c.authorName}:</strong> {c.body}
                          </span>
                          <ActionButtons
                            actions={[
                              c.hidden
                                ? { label: "Show", action: setCommentHiddenAction.bind(null, "post", c.id, false) }
                                : { label: "Hide", action: setCommentHiddenAction.bind(null, "post", c.id, true) },
                            ]}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </Panel>
          ))
        )}
      </div>
    </>
  );
}
