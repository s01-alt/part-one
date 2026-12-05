import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, safeNext } from "@/lib/auth/config";
import { OAUTH_COOKIE, exchangeCode, openOAuthState } from "@/lib/auth/google";
import { SESSION_TTL_SECONDS, createSession, upsertGoogleUser } from "@/lib/auth/store";

function fail(request: NextRequest, error: string) {
  const res = NextResponse.redirect(new URL(`/login?error=${error}`, request.url));
  res.cookies.delete({ name: OAUTH_COOKIE, path: "/api/auth" });
  return res;
}

function sameString(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** GET /api/auth/google/callback?code&state — steps 2–5 in docs/backend/auth-and-rbac.md. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  if (params.get("error")) return fail(request, "cancelled");

  const saved = openOAuthState(request.cookies.get(OAUTH_COOKIE)?.value);
  const code = params.get("code");
  const state = params.get("state");
  if (!saved || !code || !state || !sameString(state, saved.state)) return fail(request, "expired");

  try {
    const profile = await exchangeCode(code, saved.verifier);
    const user = await upsertGoogleUser(profile);
    if (user.status !== "active") return fail(request, "suspended");

    const { token } = await createSession(user.id, {
      userAgent: request.headers.get("user-agent"),
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
    });
    const fallback = user.adminRole ? "/admin" : user.sellerBrandId ? "/seller" : "/account";
    const res = NextResponse.redirect(new URL(safeNext(saved.next, fallback), request.url));
    res.cookies.delete({ name: OAUTH_COOKIE, path: "/api/auth" });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });
    return res;
  } catch (err) {
    console.error("[auth] Google sign-in failed:", err);
    return fail(request, "failed");
  }
}
