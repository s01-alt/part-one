/**
 * Email is used for sign-in codes only (D-006). Sent with Resend's HTTP API
 * (no SDK, so no lock-in: D-001).
 *
 * Without RESEND_API_KEY, development writes each email to .dev-mail/outbox.jsonl
 * and the console instead. Production refuses to run without a key.
 */
import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";

export interface Email {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export const DEV_OUTBOX = path.join(process.cwd(), ".dev-mail", "outbox.jsonl");

export async function sendEmail(email: Email): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (key) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || "Part One <onboarding@resend.dev>",
        to: [email.to],
        subject: email.subject,
        text: email.text,
        html: email.html,
      }),
    });
    if (!res.ok) throw new Error(`Resend rejected the email (${res.status}): ${await res.text()}`);
    return;
  }
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEV_OUTBOX !== "1") {
    throw new Error("RESEND_API_KEY is not set");
  }
  await mkdir(path.dirname(DEV_OUTBOX), { recursive: true });
  await appendFile(DEV_OUTBOX, JSON.stringify({ ...email, at: new Date().toISOString() }) + "\n");
  console.info(`[email:dev] to=${email.to} subject="${email.subject}"\n${email.text}`);
}
