import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { mockSignIn } from "@/lib/auth/actions";
import { demoLoginEnabled, safeNext } from "@/lib/auth/config";
import { ADMIN_ROLE_LABELS } from "@/lib/auth/permissions";
import { DEMO_USER_IDS } from "@/lib/auth/demo";
import { isGoogleConfigured } from "@/lib/auth/google";
import { EmailCodeForm } from "@/components/auth/email-code-form";
import { db } from "@/lib/db/client";

export const metadata: Metadata = { title: "Sign in" };

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9h-4v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.7V6.6h-4a12 12 0 0 0 0 10.8l4-3z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z" />
    </svg>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="mx-auto flex max-w-md flex-col gap-8 px-4 py-16">
      <div className="text-center">
        <h1 className="font-heading text-5xl uppercase">Sign in</h1>
        <p className="mt-2 text-muted-foreground">Sign in to check out, track orders, and like, save and comment.</p>
      </div>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-muted" />}>
        <LoginOptions searchParams={searchParams} />
      </Suspense>
      <p className="text-center text-xs text-muted-foreground">
        By continuing you agree to our{" "}
        <Link href="/terms" className="underline">
          Terms of Use
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="underline">
          Privacy Policy
        </Link>
        .
      </p>
    </div>
  );
}

const ERRORS: Record<string, string> = {
  cancelled: "Google sign-in was cancelled.",
  expired: "That sign-in link expired. Please try again.",
  failed: "We couldn't sign you in with Google. Please try again.",
  suspended: "This account is suspended.",
  unavailable: "Google sign-in isn't set up on this server yet.",
};

async function LoginOptions({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const params = await searchParams;
  const next = safeNext(params.next, "");
  const error = typeof params.error === "string" ? ERRORS[params.error] : undefined;
  const googleHref = `/api/auth/google/start${next ? `?next=${encodeURIComponent(next)}` : ""}`;
  const demoUsers = demoLoginEnabled()
    ? await db()
        .user.findMany({ where: { id: { in: DEMO_USER_IDS }, status: "active" }, include: { sellerBrand: { select: { name: true } } } })
        .then((rows) => DEMO_USER_IDS.map((id) => rows.find((r) => r.id === id)).filter((u) => u != null))
        .catch(() => [])
    : [];

  return (
    <>
      {error && (
        <p role="alert" className="rounded-sm bg-card px-4 py-3 text-sm shadow-sm ring-1 ring-destructive/40">
          {error}
        </p>
      )}

      {isGoogleConfigured() && (
        <a
          href={googleHref}
          className="flex h-12 w-full items-center justify-center gap-3 rounded-sm bg-card font-semibold shadow-sm ring-1 ring-black/5 hover:ring-foreground/40"
        >
          <GoogleIcon /> Continue with Google
        </a>
      )}

      <EmailCodeForm next={next} />

      {demoLoginEnabled() && (
        <section className="rounded-sm border border-dashed bg-muted p-4" aria-labelledby="demo-heading">
          <h2 id="demo-heading" className="text-sm font-semibold">
            Demo accounts
          </h2>
          <p className="mb-3 text-xs text-muted-foreground">
            Preview each role with the seeded data. Turned off when ALLOW_DEMO_LOGIN isn&apos;t set.
          </p>
          <ul className="flex flex-col gap-2">
            {demoUsers.map((u) => (
                <li key={u.id}>
                  <form action={mockSignIn}>
                    <input type="hidden" name="userId" value={u.id} />
                    <input type="hidden" name="next" value={next} />
                    <button
                      type="submit"
                      className="flex w-full items-center justify-between rounded-sm bg-card px-3 py-2 text-left text-sm ring-1 ring-black/5 hover:ring-foreground/40"
                    >
                      <span className="font-medium">{u.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {u.adminRole ? `Admin · ${ADMIN_ROLE_LABELS[u.adminRole as keyof typeof ADMIN_ROLE_LABELS]}` : u.sellerBrand ? `Seller · ${u.sellerBrand.name}` : "Customer"}
                      </span>
                    </button>
                  </form>
                </li>
              ))}
          </ul>
        </section>
      )}
    </>
  );
}
