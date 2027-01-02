/**
 * Checks that each outside service in .env is set up and reachable.
 *   npm run check:services
 * Prints only pass/fail and a hint — never the keys themselves.
 * Nothing is charged and no email is sent.
 */
import pg from "pg";
import { pgConnectionOptions } from "../src/lib/db/connection";
import { savePhoto } from "../src/lib/server/storage";

try {
  process.loadEnvFile(".env");
} catch {
  // rely on the real environment
}

type Result = { name: string; status: "ok" | "skip" | "fail"; note: string };
const results: Result[] = [];
const env = (k: string) => (process.env[k] ?? "").trim();

async function check(name: string, needed: string[], fn: () => Promise<string>) {
  const missing = needed.filter((k) => !env(k));
  if (missing.length) {
    results.push({ name, status: "skip", note: `not set: ${missing.join(", ")}` });
    return;
  }
  try {
    results.push({ name, status: "ok", note: await fn() });
  } catch (err) {
    const e = err as { message?: string; code?: string };
    const note =
      e.code === "ECONNREFUSED"
        ? "can't connect (is the database running?)"
        : e.code === "SELF_SIGNED_CERT_IN_CHAIN"
          ? "SSL certificate not trusted: set DATABASE_CA_CERT to Supabase's CA certificate"
          : e.message || e.code || String(err);
    results.push({ name, status: "fail", note });
  }
}

async function main() {
  await check("Database", ["DATABASE_URL"], async () => {
    const url = env("DATABASE_URL");
    const client = new pg.Client(pgConnectionOptions(url));
    await client.connect();
    try {
      const tables = await client.query("select count(*)::int as n from information_schema.tables where table_schema = 'public' and table_name = 'orders'");
      const host = new URL(url).hostname;
      return tables.rows[0].n
        ? `connected to ${host}; tables exist`
        : `connected to ${host}; no tables yet, run: npx prisma migrate deploy`;
    } finally {
      await client.end();
    }
  });

  await check("Auth secret", ["AUTH_SECRET"], async () => {
    if (env("AUTH_SECRET").length < 32) throw new Error("too short: use at least 32 random characters");
    if (env("AUTH_SECRET").startsWith("dev-only")) return "set (development value: use a new random one in production)";
    return "set";
  });

  await check("Google sign-in", ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"], async () => {
    if (!env("GOOGLE_CLIENT_ID").endsWith(".apps.googleusercontent.com")) throw new Error("client ID should end with .apps.googleusercontent.com");
    return `set; redirect URI must be ${env("APP_URL") || "APP_URL"}/api/auth/google/callback`;
  });

  await check("Resend email", ["RESEND_API_KEY", "EMAIL_FROM"], async () => {
    const res = await fetch("https://api.resend.com/domains?limit=100", { headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}` } });
    if (res.status === 401 || res.status === 403) throw new Error("key rejected");
    if (!res.ok) throw new Error(`Resend answered ${res.status}`);
    const body = (await res.json()) as { data?: { name: string; status: string }[] };
    const from = env("EMAIL_FROM").match(/@([^>\s]+)/)?.[1] ?? "";
    const domain = body.data?.find((d) => d.name === from);
    if (!domain) return `key works; sending domain ${from || "(none)"} not added in Resend yet`;
    return domain.status === "verified" ? `key works; ${from} verified` : `key works; ${from} is ${domain.status} (add the DNS records)`;
  });

  await check("Paystack (test mode)", ["PAYSTACK_SECRET_KEY"], async () => {
    const key = env("PAYSTACK_SECRET_KEY");
    if (key.startsWith("sk_live_")) throw new Error("this is a LIVE key: use the sk_test_ key until payments are approved");
    if (!key.startsWith("sk_test_")) throw new Error("should start with sk_test_");
    const res = await fetch("https://api.paystack.co/transaction?perPage=1", { headers: { Authorization: `Bearer ${key}` } });
    if (res.status === 401) throw new Error("key rejected");
    if (!res.ok) throw new Error(`Paystack answered ${res.status}`);
    const note = env("PAYMENT_PROVIDER") === "paystack" ? "" : " (PAYMENT_PROVIDER is not 'paystack' yet)";
    return `test key works${note}; webhook URL: ${env("APP_URL") || "APP_URL"}/api/webhooks/paystack`;
  });

  await check("Photo storage (S3)", ["S3_ENDPOINT", "S3_REGION", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY", "S3_PUBLIC_URL"], async () => {
    process.env.STORAGE_DRIVER = "s3";
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    const url = await savePhoto(new File([png], "check.png", { type: "image/png" }), "checks");
    const res = await fetch(url);
    if (!res.ok) throw new Error(`uploaded, but the public URL answered ${res.status}: is the bucket public?`);
    return `upload and public read work${env("STORAGE_DRIVER") === "s3" ? "" : " (STORAGE_DRIVER is not 's3' yet)"}`;
  });

  await check("Photo storage (Supabase)", ["SUPABASE_URL", "SUPABASE_SECRET_KEY"], async () => {
    process.env.STORAGE_DRIVER = "supabase";
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    const url = await savePhoto(new File([png], "check.png", { type: "image/png" }), "checks");
    const res = await fetch(url);
    if (!res.ok) throw new Error(`uploaded, but the public URL answered ${res.status}: is the bucket public?`);
    return "upload and public read work";
  });

  await check("WhatsApp number", ["WHATSAPP_NUMBER"], async () => "set");

  for (const k of ["ALLOW_LIVE_PAYMENTS"]) {
    if (env(k) === "1") results.push({ name: k, status: "fail", note: "set to 1: live payments must stay off for now" });
  }

  const icon = { ok: "✓", skip: "–", fail: "✗" };
  for (const r of results) console.log(`${icon[r.status]} ${r.name.padEnd(22)} ${r.note}`);
  if (results.some((r) => r.status === "fail")) process.exitCode = 1;
}

main();
