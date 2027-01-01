/**
 * Users and sessions in Postgres (docs/backend/auth-and-rbac.md).
 * The cookie holds a random 32-byte token; only its SHA-256 hash is stored.
 */
import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db/client";
import type { GoogleProfile } from "@/lib/auth/google";
import type { AdminRole, User } from "@/lib/types";

export { SESSION_COOKIE } from "@/lib/auth/config";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
const SLIDE_AFTER_MS = 1000 * 60 * 60 * 24;

const hashToken = (token: string) => createHash("sha256").update(token).digest();
const newId = (prefix: string) => `${prefix}_${randomBytes(12).toString("base64url")}`;

export function founderEmails(): string[] {
  return (process.env.FOUNDER_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

type DbUser = Awaited<ReturnType<ReturnType<typeof db>["user"]["findUniqueOrThrow"]>>;

export function toUser(u: DbUser): User {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    avatarUrl: u.avatarUrl,
    sellerBrandId: u.sellerBrandId,
    adminRole: (u.adminRole as AdminRole | null) ?? null,
    status: u.status === "suspended" ? "suspended" : "active",
    phone: u.phone,
    phoneVerified: Boolean(u.phoneVerifiedAt),
    createdAt: u.createdAt.toISOString(),
  };
}

/** Finds the user for this Google account, linking by verified email or creating one. */
export async function upsertGoogleUser(profile: GoogleProfile): Promise<User> {
  const client = db();
  const makeFounder = founderEmails().includes(profile.email);

  const user = await client.$transaction(async (tx) => {
    const linked = await tx.oAuthAccount.findUnique({
      where: { provider_providerUserId: { provider: "google", providerUserId: profile.sub } },
      include: { user: true },
    });
    let u = linked?.user ?? (await tx.user.findUnique({ where: { email: profile.email } }));
    if (!u) {
      u = await tx.user.create({
        data: { id: newId("usr"), email: profile.email, name: profile.name, avatarUrl: profile.picture },
      });
    }
    if (!linked) {
      await tx.oAuthAccount.create({ data: { provider: "google", providerUserId: profile.sub, userId: u.id } });
    }
    return tx.user.update({
      where: { id: u.id },
      data: {
        avatarUrl: profile.picture,
        ...(makeFounder && !u.adminRole ? { adminRole: "founder" } : {}),
      },
    });
  });
  return toUser(user);
}

export async function createSession(userId: string, meta: { userAgent: string | null; ip: string | null }) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
  await db().session.create({
    data: {
      id: newId("ses"),
      tokenHash: hashToken(token),
      userId,
      expiresAt,
      userAgent: meta.userAgent?.slice(0, 500) ?? null,
      ip: meta.ip,
    },
  });
  return { token, expiresAt };
}

/** Returns the active user for a session token, sliding the expiry at most once a day. */
export async function userForSessionToken(token: string): Promise<User | null> {
  const client = db();
  const session = await client.session.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
  const now = Date.now();
  if (!session || session.revokedAt || session.expiresAt.getTime() <= now) return null;
  if (session.user.status !== "active") return null;
  if (now - session.lastSeenAt.getTime() > SLIDE_AFTER_MS) {
    await client.session.update({
      where: { id: session.id },
      data: { lastSeenAt: new Date(now), expiresAt: new Date(now + SESSION_TTL_SECONDS * 1000) },
    });
  }
  return toUser(session.user);
}

export async function revokeSessionToken(token: string): Promise<void> {
  await db().session.updateMany({
    where: { tokenHash: hashToken(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
