"use server";

import { db } from "@/lib/db/client";
import { newId } from "@/lib/ids";
import type { WaitlistRole } from "@/lib/types";

/**
 * Pre-launch waitlist sign-up, saved to `waitlist_entries` (unique email).
 * Joining twice with the same email keeps one entry and updates its details.
 */

export type WaitlistResult =
  | { ok: true; stored: boolean }
  | { ok: false; field?: "name" | "email" | "role"; error: string };

const ROLES: WaitlistRole[] = ["shopper", "brand"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function joinWaitlist(input: {
  name: string;
  email: string;
  role: WaitlistRole;
  city?: string;
}): Promise<WaitlistResult> {
  const name = input.name?.trim().slice(0, 80) ?? "";
  const email = input.email?.trim().toLowerCase().slice(0, 254) ?? "";
  const city = input.city?.trim().slice(0, 60) || null;

  if (name.length < 2) return { ok: false, field: "name", error: "Tell us your name so we know who's coming through." };
  if (!EMAIL.test(email)) return { ok: false, field: "email", error: "Enter a valid email address." };
  if (!ROLES.includes(input.role)) return { ok: false, field: "role", error: "Pick how you'll use Part One." };

  try {
    await db().waitlistEntry.upsert({
      where: { email },
      update: { name, role: input.role, city },
      create: { id: newId("wl"), name, email, role: input.role, city },
    });
  } catch (err) {
    console.error("[waitlist] could not save:", err);
    return { ok: false, error: "We couldn't save your spot. Please try again in a minute." };
  }
  return { ok: true, stored: true };
}
