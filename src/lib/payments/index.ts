import { fake } from "@/lib/payments/fake";
import { paystack } from "@/lib/payments/paystack";
import type { PaymentProvider } from "@/lib/payments/types";

export function fakePaymentsAllowed(): boolean {
  return process.env.PAYMENT_PROVIDER === "fake" && (process.env.NODE_ENV !== "production" || process.env.ALLOW_FAKE_PAYMENTS === "1");
}

/** PAYMENT_PROVIDER=paystack (test keys) or fake (development only). */
export function paymentProvider(): PaymentProvider {
  if (process.env.PAYMENT_PROVIDER === "fake") {
    if (!fakePaymentsAllowed()) throw new Error("The fake payment provider is for development only");
    return fake;
  }
  return paystack;
}

export function providerByName(name: string): PaymentProvider | null {
  if (name === "paystack") return paystack;
  if (name === "fake") return fakePaymentsAllowed() ? fake : null;
  return null;
}
