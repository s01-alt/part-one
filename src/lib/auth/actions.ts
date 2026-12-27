"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { users } from "@/lib/mock/accounts";
import { MOCK_SESSION_COOKIE, SESSION_COOKIE, demoLoginEnabled, safeNext } from "@/lib/auth/config";
import { revokeSessionToken } from "@/lib/auth/store";

/** Demo sign-in with a mock account. Refused unless ALLOW_DEMO_LOGIN=1 (D-043). */
export async function mockSignIn(formData: FormData) {
  if (!demoLoginEnabled()) throw new Error("Demo sign-in is disabled");
  const userId = String(formData.get("userId") ?? "");
  const user = users.find((u) => u.id === userId);
  if (!user) throw new Error("Unknown demo user");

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
