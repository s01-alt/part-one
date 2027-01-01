import { createHmac, timingSafeEqual } from "node:crypto";

/** Paystack signs webhooks with HMAC-SHA512 of the raw body, keyed by the secret key. */
export function hmacSha512(secret: string, body: string): string {
  return createHmac("sha512", secret).update(body).digest("hex");
}

export function signatureMatches(secret: string, body: string, signature: string | null): boolean {
  if (!secret || !signature) return false;
  const expected = Buffer.from(hmacSha512(secret, body));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
