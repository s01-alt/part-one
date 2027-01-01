/**
 * Paystack (test mode only until the legal questions are answered — do not take live payments).
 * Docs: https://paystack.com/docs/api/transaction/ and /payments/webhooks/
 *
 * Split payments with the brand's share held until release are the preferred
 * design but Paystack has not confirmed it (see docs/legal-requirements.md),
 * so this integration charges the full amount to Part One's test account.
 */
import { signatureMatches } from "@/lib/payments/signature";
import type { ChargeEvent, InitializeInput, PaymentProvider } from "@/lib/payments/types";

const API = "https://api.paystack.co";

function secret(): string {
  const key = process.env.PAYSTACK_SECRET_KEY ?? "";
  if (!key) throw new Error("PAYSTACK_SECRET_KEY is not set");
  if (!key.startsWith("sk_test_") && process.env.ALLOW_LIVE_PAYMENTS !== "1") {
    throw new Error("Refusing a live Paystack key: live payments are not allowed yet (docs/legal-requirements.md)");
  }
  return key;
}

export const paystack: PaymentProvider = {
  name: "paystack",
  async initialize(input: InitializeInput) {
    const res = await fetch(`${API}/transaction/initialize`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: input.email,
        amount: input.amount,
        currency: "NGN",
        reference: input.reference,
        callback_url: input.callbackUrl,
        metadata: input.metadata,
      }),
    });
    const json = (await res.json()) as { status: boolean; message: string; data?: { authorization_url: string } };
    if (!res.ok || !json.status || !json.data) throw new Error(`Paystack initialize failed: ${json.message}`);
    return { authorizationUrl: json.data.authorization_url };
  },
  verifySignature(rawBody, signature) {
    return signatureMatches(process.env.PAYSTACK_SECRET_KEY ?? "", rawBody, signature);
  },
  parseEvent(rawBody): ChargeEvent {
    const body = JSON.parse(rawBody) as { event: string; data: { reference: string; amount: number; currency: string; id?: number } };
    return {
      event: body.event,
      reference: body.data.reference,
      amount: body.data.amount,
      currency: body.data.currency,
      key: `${body.event}:${body.data.reference}`,
      raw: body,
    };
  },
  async confirm(reference) {
    const res = await fetch(`${API}/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secret()}` },
    });
    const json = (await res.json()) as { status: boolean; data?: { status: string; amount: number; currency: string } };
    return {
      ok: Boolean(res.ok && json.status && json.data?.status === "success"),
      amount: json.data?.amount ?? 0,
      currency: json.data?.currency ?? "",
    };
  },
};
