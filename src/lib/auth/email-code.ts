/**
 * Sign-in with a 6-digit email code (docs/version-1-updates.md → Sign-in).
 *
 *  - Only an HMAC of the code is stored (keyed by AUTH_SECRET, bound to the email).
 *  - A code expires after 10 minutes and allows 3 tries.
 *  - Requests are limited per email and per IP.
 *  - A correct code creates the same session as Google sign-in, and the same
 *    verified email opens the same account (users.email is unique).
 */
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db/client";
import { newId } from "@/lib/ids";
import { sendEmail } from "@/lib/server/email";
import { founderEmails, toUser } from "@/lib/auth/store";
import type { User } from "@/lib/types";

export const CODE_TTL_MS = 10 * 60 * 1000;
export const MAX_ATTEMPTS = 3;
export const RATE_WINDOW_MS = 15 * 60 * 1000;
export const MAX_CODES_PER_EMAIL = 3;
/**
 * Codes per IP per window. Generous because Nigerian mobile networks put many
 * people behind one shared IP (carrier-grade NAT). Override with AUTH_CODES_PER_IP.
 */
export function maxCodesPerIp(): number {
  const n = Number(process.env.AUTH_CODES_PER_IP);
  return Number.isInteger(n) && n > 0 ? n : 30;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normaliseEmail(input: unknown): string | null {
  const email = String(input ?? "").trim().toLowerCase().slice(0, 254);
  return EMAIL.test(email) ? email : null;
}

function authSecret(): string {
  const s = process.env.AUTH_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET must be set (32+ characters)");
  return "dev-only-auth-secret-change-me-0123456789abcdef";
}

export function hashCode(email: string, code: string): string {
  return createHmac("sha256", authSecret()).update(`${email}:${code}`).digest("hex");
}

export type RequestResult = { ok: true } | { ok: false; error: string };

export async function requestEmailCode(rawEmail: unknown, ip: string | null): Promise<RequestResult> {
  const email = normaliseEmail(rawEmail);
  if (!email) return { ok: false, error: "Enter a valid email address." };

  const since = new Date(Date.now() - RATE_WINDOW_MS);
  const [byEmail, byIp] = await Promise.all([
    db().emailCode.count({ where: { email, createdAt: { gte: since } } }),
    ip ? db().emailCode.count({ where: { ip, createdAt: { gte: since } } }) : Promise.resolve(0),
  ]);
  if (byEmail >= MAX_CODES_PER_EMAIL || byIp >= maxCodesPerIp()) {
    return { ok: false, error: "Too many codes requested. Wait 15 minutes and try again." };
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  // A new code replaces older unused ones.
  await db().emailCode.updateMany({ where: { email, consumedAt: null }, data: { consumedAt: new Date() } });
  await db().emailCode.create({
    data: { id: newId("eml"), email, codeHash: hashCode(email, code), expiresAt: new Date(Date.now() + CODE_TTL_MS), ip },
  });
  try {
    await sendEmail({
      to: email,
      subject: `${code} is your Part One sign-in code`,
      text: `Your Part One sign-in code is ${code}.\n\nIt expires in 10 minutes. If you didn't ask for it, ignore this email.`,
      html: `<p>Your Part One sign-in code is</p><p style="font-size:28px;font-weight:700;letter-spacing:4px">${code}</p><p>It expires in 10 minutes. If you didn't ask for it, ignore this email.</p>`,
    });
  } catch (err) {
    // Email provider missing or down: tell the visitor instead of crashing the page.
    console.error("[auth] could not send sign-in code:", err);
    return { ok: false, error: "We couldn't send your code right now. Try again in a few minutes." };
  }
  return { ok: true };
}

export type VerifyResult = { ok: true; user: User } | { ok: false; error: string };

export async function verifyEmailCode(rawEmail: unknown, rawCode: unknown): Promise<VerifyResult> {
  const email = normaliseEmail(rawEmail);
  const code = String(rawCode ?? "").replace(/\s/g, "");
  if (!email || !/^\d{6}$/.test(code)) return { ok: false, error: "Enter the 6-digit code from your email." };

  const row = await db().emailCode.findFirst({
    where: { email, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!row || row.expiresAt.getTime() <= Date.now()) {
    return { ok: false, error: "That code has expired. Request a new one." };
  }
  if (row.attempts >= MAX_ATTEMPTS) {
    return { ok: false, error: "Too many wrong tries. Request a new code." };
  }
  // Count the try before comparing, so parallel guesses can't exceed the limit.
  const counted = await db().emailCode.updateMany({
    where: { id: row.id, attempts: { lt: MAX_ATTEMPTS }, consumedAt: null },
    data: { attempts: { increment: 1 } },
  });
  if (counted.count === 0) return { ok: false, error: "Too many wrong tries. Request a new code." };

  const expected = Buffer.from(row.codeHash, "hex");
  const given = Buffer.from(hashCode(email, code), "hex");
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    const left = MAX_ATTEMPTS - (row.attempts + 1);
    return { ok: false, error: left > 0 ? `That code is wrong. ${left} ${left === 1 ? "try" : "tries"} left.` : "Too many wrong tries. Request a new code." };
  }

  const consumed = await db().emailCode.updateMany({ where: { id: row.id, consumedAt: null }, data: { consumedAt: new Date() } });
  if (consumed.count === 0) return { ok: false, error: "That code was already used. Request a new one." };

  const makeFounder = founderEmails().includes(email);
  const existing = await db().user.findUnique({ where: { email } });
  const user =
    existing ??
    (await db().user.create({
      data: { id: newId("usr"), email, name: email.split("@")[0].slice(0, 60), ...(makeFounder ? { adminRole: "founder" } : {}) },
    }));
  if (existing && makeFounder && !existing.adminRole) {
    await db().user.update({ where: { id: existing.id }, data: { adminRole: "founder" } });
    existing.adminRole = "founder";
  }
  return { ok: true, user: toUser(user) };
}
