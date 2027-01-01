/**
 * Platform settings (one row). Rates are basis points in the database and
 * fractions in the app. Never hard-code a rate at a call site.
 */
import { db } from "@/lib/db/client";
import type { PlatformSettings } from "@/lib/types";

export const bpsToRate = (bps: number) => bps / 10_000;
export const rateToBps = (rate: number) => Math.round(rate * 10_000);

export async function getSettings(): Promise<PlatformSettings> {
  const row = await db().platformSettings.upsert({ where: { id: "default" }, update: {}, create: { id: "default" } });
  return {
    defaultCommissionRate: bpsToRate(row.commissionRateBps),
    vatRate: bpsToRate(row.vatRateBps),
    maxReferralDiscount: bpsToRate(row.maxReferralDiscountBps),
  };
}
