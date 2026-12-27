import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/auth/config";
import { OAUTH_COOKIE, OAUTH_COOKIE_MAX_AGE, createAuthorization, isGoogleConfigured, sealOAuthState } from "@/lib/auth/google";

/** GET /api/auth/google/start?next=/checkout — step 1 in docs/backend/auth-and-rbac.md. */
export function GET(request: NextRequest) {
  if (!isGoogleConfigured()) {
    return NextResponse.redirect(new URL("/login?error=unavailable", request.url));
  }
  const next = safeNext(request.nextUrl.searchParams.get("next"), "");
  const { url, state } = createAuthorization(next);
  const res = NextResponse.redirect(url);
  res.cookies.set(OAUTH_COOKIE, sealOAuthState(state), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth",
    maxAge: OAUTH_COOKIE_MAX_AGE,
  });
  return res;
}
