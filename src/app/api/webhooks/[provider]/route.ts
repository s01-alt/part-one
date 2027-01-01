import { NextResponse, type NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { db } from "@/lib/db/client";
import { newId } from "@/lib/ids";
import { TAGS } from "@/lib/data/tags";
import { providerByName } from "@/lib/payments";
import { failPayment, markOrderPaid } from "@/lib/orders/service";

/**
 * POST /api/webhooks/paystack (and /fake in development).
 *
 * 1. Verify the signature over the raw body — reject anything unsigned.
 * 2. Store the event once (unique provider + event key), so retries are no-ops.
 * 3. For charge.success: check amount and currency, optionally re-verify with
 *    the provider's API, then mark the order paid. This is the only automatic
 *    way an order becomes paid.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/webhooks/[provider]">) {
  const { provider: name } = await ctx.params;
  const provider = providerByName(name);
  if (!provider) return NextResponse.json({ error: "Unknown provider" }, { status: 404 });

  const raw = await request.text();
  const signature = request.headers.get("x-paystack-signature");
  const valid = provider.verifySignature(raw, signature);

  let event;
  try {
    event = provider.parseEvent(raw);
  } catch {
    return NextResponse.json({ error: "Bad payload" }, { status: 400 });
  }

  if (!valid) {
    // Logged for the System page, but never acted on.
    await db().webhookEvent
      .create({ data: { id: newId("whk"), provider: name, eventType: event.event, eventKey: `invalid:${newId("x")}`, payload: JSON.parse(raw), signatureValid: false, status: "ignored", error: "Invalid signature" } })
      .catch(() => null);
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const existing = await db().webhookEvent.findUnique({ where: { provider_eventKey: { provider: name, eventKey: event.key } } });
  if (existing?.status === "processed") return NextResponse.json({ ok: true, duplicate: true });
  const record =
    existing ??
    (await db().webhookEvent.create({
      data: { id: newId("whk"), provider: name, eventType: event.event, eventKey: event.key, payload: JSON.parse(raw), signatureValid: true },
    }));

  try {
    if (event.event === "charge.success") {
      if (provider.confirm) {
        const check = await provider.confirm(event.reference);
        if (!check.ok || check.amount !== event.amount) throw new Error("Provider verification did not confirm this charge");
      }
      const res = await markOrderPaid(event.reference, { source: "webhook", provider: name, amount: event.amount, currency: event.currency, raw: event.raw });
      if (!res.ok) throw new Error(res.error);
      revalidateTag(TAGS.catalog, "max");
    } else if (event.event === "charge.failed") {
      const payment = await db().payment.findUnique({ where: { reference: event.reference }, select: { provider: true } });
      if (payment?.provider !== name) throw new Error(`Payment ${event.reference} doesn't belong to ${name}`);
      await failPayment(event.reference, "Payment failed");
      revalidateTag(TAGS.catalog, "max");
    } else {
      await db().webhookEvent.update({ where: { id: record.id }, data: { status: "ignored", processedAt: new Date() } });
      return NextResponse.json({ ok: true, ignored: true });
    }
    await db().webhookEvent.update({ where: { id: record.id }, data: { status: "processed", processedAt: new Date(), error: null } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[webhook]", name, event.key, message);
    await db().webhookEvent.update({ where: { id: record.id }, data: { status: "failed", error: message.slice(0, 500) } });
    // 200 for a permanent mismatch would hide it; 500 makes Paystack retry later.
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
