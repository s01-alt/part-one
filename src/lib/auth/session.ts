/**
 * Current-user lookup for server components, actions and route handlers.
 *
 * Real sign-in: the `p1_session` cookie set after Google sign-in, checked
 * against the `sessions` table (lib/auth/store.ts). Demo sign-in: the old
 * mock cookie, honoured only when ALLOW_DEMO_LOGIN=1 (D-043).
 *
 * Server-only: reads cookies(). With Cache Components, call it inside a
 * <Suspense> boundary, never at the top level of a layout.
 */
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db/client";
import { DEMO_USER_IDS } from "@/lib/auth/demo";
import { can, type Permission } from "@/lib/auth/permissions";
import { MOCK_SESSION_COOKIE, SESSION_COOKIE, demoLoginEnabled } from "@/lib/auth/config";
import { toUser, userForSessionToken } from "@/lib/auth/store";
import type { User } from "@/lib/types";

export { SESSION_COOKIE, MOCK_SESSION_COOKIE };

/** GET /v1/me — memoised per request. */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    try {
      return await userForSessionToken(token);
    } catch (err) {
      console.error("[auth] session lookup failed:", err);
      return null;
    }
  }
  if (!demoLoginEnabled()) return null;
  const id = jar.get(MOCK_SESSION_COOKIE)?.value;
  if (!id || !DEMO_USER_IDS.includes(id)) return null;
  try {
    const user = await db().user.findUnique({ where: { id } });
    return user && user.status === "active" ? toUser(user) : null;
  } catch (err) {
    console.error("[auth] demo user lookup failed:", err);
    return null;
  }
});

export async function requireUser(next = "/account"): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

export async function requireSeller(): Promise<User & { sellerBrandId: string }> {
  const user = await requireUser("/seller");
  if (!user.sellerBrandId) redirect("/sell/apply");
  return user as User & { sellerBrandId: string };
}

export async function requireAdmin(permission: Permission = "admin.dashboard.view"): Promise<User> {
  const user = await requireUser("/admin");
  if (!can(user, permission)) redirect(user.adminRole ? "/admin?denied=1" : "/account");
  return user;
}
