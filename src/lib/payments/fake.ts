/**
 * "Fake Paystack" for local development and end-to-end tests. It behaves like
 * Paystack's hosted page: /dev/pay/[reference] lets you approve or decline,
 * and approval sends a signed charge.success webhook to our real webhook
 * route, so the same verification code runs. Never enabled in production.
 */
import { signatureMatches } from "@/lib/payments/signature";
import type { ChargeEvent, PaymentProvider } from "@/lib/payments/types";

export function fakeSecret(): string {
  return process.env.FAKE_PAYSTACK_SECRET || "dev-only-fake-paystack-secret";
}

export const fake: PaymentProvider = {
  name: "fake",
  async initialize(input) {
    return { authorizationUrl: `/dev/pay/${encodeURIComponent(input.reference)}` };
  },
  verifySignature(rawBody, signature) {
    return signatureMatches(fakeSecret(), rawBody, signature);
  },
  parseEvent(rawBody): ChargeEvent {
    const body = JSON.parse(rawBody) as { event: string; data: { reference: string; amount: number; currency: string } };
    return {
      event: body.event,
      reference: body.data.reference,
      amount: body.data.amount,
      currency: body.data.currency,
      key: `${body.event}:${body.data.reference}`,
      raw: body,
    };
  },
};
