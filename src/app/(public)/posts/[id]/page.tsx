import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PostCard } from "@/components/feed/post-card";
import { CommentComposer, ReportButton, SignInToComment } from "@/components/product/viewer-actions";
import { getCurrentUser } from "@/lib/auth/session";
import { likedPostIds } from "@/lib/data/account";
import { getPost, listPostComments, listPostIds } from "@/lib/data/catalog";
import { formatDate } from "@/lib/format";

export async function generateStaticParams() {
  return (await listPostIds()).map((id) => ({ id }));
}

export async function generateMetadata({ params }: PageProps<"/posts/[id]">): Promise<Metadata> {
  const post = await getPost((await params).id);
  return post ? { title: `${post.product.brand.name}: ${post.caption.slice(0, 60)}` } : { title: "Post not found" };
}

/** One brand post with its comments. */
/** The URL is read inside Suspense so navigation can show the placeholder at once (instant navigation). */
export default function PostPage({ params }: PageProps<"/posts/[id]">) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-10 sm:px-6"><div className="h-[70vh] animate-pulse rounded-sm bg-muted" /></div>}>
      <PostPageContent params={params} />
    </Suspense>
  );
}

async function PostPageContent({ params }: { params: PageProps<"/posts/[id]">["params"] }) {
  const { id } = await params;
  const post = await getPost(id);
  if (!post) notFound();

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-8 px-4 py-10">
      <Suspense fallback={<PostCard post={post} viewer={null} />}>
        <PostWithViewer post={post} />
      </Suspense>
      <section id="comments" className="flex flex-col gap-5">
        <h2 className="font-heading text-3xl uppercase">Comments</h2>
        <Suspense fallback={<SignInToComment next={`/posts/${id}`} />}>
          <ComposerSlot postId={id} />
        </Suspense>
        <Suspense fallback={<div className="h-24 animate-pulse rounded-sm bg-muted" />}>
          <PostComments postId={id} />
        </Suspense>
      </section>
    </div>
  );
}

async function PostWithViewer({ post }: { post: NonNullable<Awaited<ReturnType<typeof getPost>>> }) {
  const user = await getCurrentUser();
  const liked = user ? (await likedPostIds(user.id, [post.id])).includes(post.id) : null;
  return <PostCard post={post} viewer={user ? { liked: Boolean(liked) } : null} />;
}

async function ComposerSlot({ postId }: { postId: string }) {
  const user = await getCurrentUser();
  return user ? <CommentComposer userName={user.name} postId={postId} /> : <SignInToComment next={`/posts/${postId}`} />;
}

async function ReportCommentSlot({ commentId }: { commentId: string }) {
  const user = await getCurrentUser();
  return user ? <ReportButton targetType="post_comment" targetId={commentId} label="Report" /> : null;
}

async function PostComments({ postId }: { postId: string }) {
  const comments = await listPostComments(postId);
  return (
    <ul className="flex flex-col gap-5">
      {comments.map((c) => (
        <li key={c.id} className="flex gap-3" data-testid="post-comment">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold" aria-hidden>
            {c.authorName.slice(0, 1)}
          </span>
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-medium">
              {c.authorName} <span className="font-normal text-muted-foreground">· {formatDate(c.createdAt)}</span>
            </span>
            <p>{c.body}</p>
            <Suspense fallback={null}>
              <ReportCommentSlot commentId={c.id} />
            </Suspense>
          </div>
        </li>
      ))}
      {!comments.length && <li className="text-sm text-muted-foreground">No comments yet.</li>}
    </ul>
  );
}
