"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db/client";
import { MOCK_SESSION_COOKIE, SESSION_COOKIE, demoLoginEnabled, safeNext } from "@/lib/auth/config";
import { requestEmailCode, verifyEmailCode } from "@/lib/auth/email-code";
import { SESSION_TTL_SECONDS, createSession, revokeSessionToken } from "@/lib/auth/store";
import { DEMO_USER_IDS } from "@/lib/auth/demo";

async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

export type CodeState = { step: "email" | "code"; email?: string; error?: string; next?: string };

/** Step 1: email a 6-digit code. Step 2: check it and start a session (same session as Google). */
export async function emailCodeAction(prev: CodeState, formData: FormData): Promise<CodeState> {
  const next = safeNext(formData.get("next"), "");
  const intent = String(formData.get("intent") ?? "send");

  if (intent === "send" || intent === "resend") {
    const email = String(formData.get("email") ?? prev.email ?? "");
    const res = await requestEmailCode(email, await clientIp());
    if (!res.ok) return { step: intent === "resend" ? "code" : "email", email, error: res.error, next };
    return { step: "code", email: email.trim().toLowerCase(), next };
  }

  if (intent === "change") return { step: "email", next };

  const email = prev.email ?? String(formData.get("email") ?? "");
  const result = await verifyEmailCode(email, formData.get("code"));
  if (!result.ok) return { step: "code", email, error: result.error, next };
  if (result.user.status !== "active") return { step: "email", error: "This account is suspended.", next };

  const h = await headers();
  const { token } = await createSession(result.user.id, { userAgent: h.get("user-agent"), ip: await clientIp() });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  const fallback = result.user.adminRole ? "/admin" : result.user.sellerBrandId ? "/seller" : "/account";
  redirect(safeNext(next, fallback));
}

/** Demo sign-in with a seeded demo account. Refused unless ALLOW_DEMO_LOGIN=1 (D-043). */
export async function mockSignIn(formData: FormData) {
  if (!demoLoginEnabled()) throw new Error("Demo sign-in is disabled");
  const userId = String(formData.get("userId") ?? "");
  if (!DEMO_USER_IDS.includes(userId)) throw new Error("Unknown demo user");
  const user = await db().user.findUnique({ where: { id: userId } });
  if (!user) throw new Error("Demo user not found — run npm run db:seed");

  (await cookies()).set(MOCK_SESSION_COOKIE, user.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });

  const fallback = user.adminRole ? "/admin" : user.sellerBrandId ? "/seller" : "/account";
  redirect(safeNext(formData.get("next"), fallback));
}

/** Revokes the database session (if any) and clears both cookies. */
export async function signOut() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    try {
      await revokeSessionToken(token);
    } catch (err) {
      console.error("[auth] could not revoke session:", err);
    }
  }
  jar.delete(SESSION_COOKIE);
  jar.delete(MOCK_SESSION_COOKIE);
  redirect("/");
}
