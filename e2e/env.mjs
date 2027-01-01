// Environment for the end-to-end test server. Uses a separate local database
// (partone_test) that is wiped and re-seeded before every run.
export const E2E_PORT = 3100;
export const E2E_URL = `http://localhost:${E2E_PORT}`;
export const E2E_DB = process.env.E2E_DATABASE_URL || "postgresql://postgres@localhost:5433/partone_test";

export const e2eEnv = {
  DATABASE_URL: E2E_DB,
  DIRECT_URL: E2E_DB,
  APP_URL: E2E_URL,
  ALLOW_DEMO_LOGIN: "1",
  AUTH_SECRET: "e2e-only-auth-secret-not-for-real-use",
  FOUNDER_EMAILS: "founder@partone.example",
  PAYMENT_PROVIDER: "fake",
  ALLOW_FAKE_PAYMENTS: "1",
  FAKE_PAYSTACK_SECRET: "e2e-fake-paystack-secret",
  PAYSTACK_SECRET_KEY: "",
  RESEND_API_KEY: "",
  ALLOW_DEV_OUTBOX: "1",
  STORAGE_DRIVER: "local",
  GOOGLE_CLIENT_ID: "",
  GOOGLE_CLIENT_SECRET: "",
  WHATSAPP_NUMBER: "+234 800 000 0000",
  // Every test signs in from the same local IP.
  AUTH_CODES_PER_IP: "500",
};
