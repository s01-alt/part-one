/**
 * Payment method behind one interface, so it can change (docs/version-1-updates.md → Payments).
 * Orders are marked paid ONLY from a verified webhook or an admin's manual
 * confirmation — never from the browser redirect.
 */
export interface InitializeInput {
  reference: string;
  /** Kobo */
  amount: number;
  email: string;
  callbackUrl: string;
  metadata: Record<string, string>;
}

export interface ChargeEvent {
  /** e.g. "charge.success" */
  event: string;
  reference: string;
  /** Kobo */
  amount: number;
  currency: string;
  /** Unique key for idempotency (event + reference). */
  key: string;
  raw: unknown;
}

export interface PaymentProvider {
  name: "paystack" | "fake";
  /** Returns the page the buyer is sent to. */
  initialize(input: InitializeInput): Promise<{ authorizationUrl: string }>;
  /** Checks the webhook signature over the raw body. */
  verifySignature(rawBody: string, signature: string | null): boolean;
  parseEvent(rawBody: string): ChargeEvent;
  /** Optional second check with the provider's API before marking paid. */
  confirm?(reference: string): Promise<{ ok: boolean; amount: number; currency: string }>;
}
