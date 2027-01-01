import { NextResponse, type NextRequest } from "next/server";
import { connection } from "next/server";
import { db } from "@/lib/db/client";
import { REFERRAL_COOKIE } from "@/lib/orders/constants";

/**
 * GET /r/CODE — a brand's referral link. Remembers the code for 7 days and
 * opens the brand's page. Clicks are not counted: only completed purchases
 * count against the link's limit.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/r/[code]">) {
  await connection();
  const { code } = await ctx.params;
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 40);
  const link = clean ? await db().referralLink.findUnique({ where: { code: clean }, include: { brand: { select: { slug: true, status: true } } } }) : null;
  if (!link || !link.active || link.usedCount >= link.maxUses || link.brand.status !== "approved") {
    return NextResponse.redirect(new URL("/shop?ref=expired", request.url));
  }
  const res = NextResponse.redirect(new URL(`/brands/${link.brand.slug}?ref=${link.code}`, request.url));
  res.cookies.set(REFERRAL_COOKIE, link.code, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 7 });
  return res;
}
