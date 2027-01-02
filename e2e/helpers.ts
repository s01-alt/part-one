import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, type Browser, type Page } from "@playwright/test";
import pg from "pg";
import { E2E_DB } from "./env.mjs";

/** Direct database access for checking what the app stored. */
const pool = new pg.Pool({ connectionString: E2E_DB, max: 2 });
export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await pool.query(text, params);
  return res.rows as T[];
}
export async function one<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T> {
  const rows = await sql<T>(text, params);
  if (rows.length !== 1) throw new Error(`Expected 1 row, got ${rows.length}: ${text}`);
  return rows[0];
}
export async function closeDb() {
  await pool.end();
}

/** A unique email for each run, so tests never collide with old data. */
export function uniqueEmail(label: string): string {
  return `e2e-${label}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}@example.com`;
}

const OUTBOX = path.join(process.cwd(), ".dev-mail", "outbox.jsonl");

/** The latest sign-in code emailed to this address (from the dev outbox). */
export function latestCode(email: string): string {
  const lines = readFileSync(OUTBOX, "utf8").trim().split("\n").map((l) => JSON.parse(l) as { to: string; subject: string });
  const mine = lines.filter((l) => l.to === email.toLowerCase());
  if (!mine.length) throw new Error(`No email sent to ${email}`);
  const match = mine[mine.length - 1].subject.match(/\b(\d{6})\b/);
  if (!match) throw new Error("No code in email");
  return match[1];
}

export async function requestCode(page: Page, email: string) {
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.locator("#login-email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();
  await expect(page.getByLabel("Sign-in code")).toBeVisible();
}

export async function signInWithEmail(page: Page, email: string) {
  await requestCode(page, email);
  await page.getByLabel("Sign-in code").fill(latestCode(email));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

/** Demo accounts (ALLOW_DEMO_LOGIN=1): usr_customer, usr_seller (Severe Nature), usr_founder, usr_reports, usr_dev. */
export async function signInDemo(page: Page, userId: string) {
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.locator(`form:has(input[name="userId"][value="${userId}"]) button`).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

/** A fresh browser (own cookies and cart) signed in as someone. */
export async function asDemo(browser: Browser, userId: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signInDemo(page, userId);
  return page;
}
export async function asEmail(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signInWithEmail(page, email);
  return page;
}

/** A real 1×1 PNG (passes the server's file-type check). */
export const PNG = {
  name: "photo.png",
  mimeType: "image/png",
  buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"),
};

export async function addToCart(page: Page, productSlug: string, size = "M") {
  await page.goto(`/products/${productSlug}`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: size, exact: true }).click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("button", { name: "Added to cart" })).toBeVisible();
}

/** The WhatsApp code shown the last time checkout asked a buyer to verify their phone. */
export let lastPhoneCode: string | null = null;

/**
 * Fill the checkout form and start payment; returns the order id once on the (fake) payment page.
 * A new phone must be verified first (D-057): the code is shown, an admin's approval is simulated
 * in the database, and Pay is pressed again.
 */
export async function checkout(page: Page, area = "Lekki"): Promise<string> {
  await page.goto("/checkout");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Full name").fill("E2E Buyer");
  await page.getByLabel("Phone number").fill("0803 123 4567");
  await page.getByLabel("Street address").fill("1 Test Street");
  await page.getByLabel("Area (Lagos)").selectOption(area);
  await page.getByLabel("Neighbourhood / landmark").fill("Near the roundabout");
  await page.getByRole("button", { name: /with Paystack/ }).click();
  const code = page.getByTestId("phone-code");
  await expect(code.or(page.getByRole("button", { name: "Pay (test)" }))).toBeVisible({ timeout: 20_000 });
  if (await code.isVisible()) {
    lastPhoneCode = (await code.textContent())?.trim() ?? null;
    await expect(page).toHaveURL(/\/checkout$/); // no order or payment started yet
    await sql("update phone_verifications set status = 'verified', reviewed_at = now() where code = $1", [lastPhoneCode]);
    await sql("update users set phone_verified_at = now() where id = (select user_id from phone_verifications where code = $1)", [lastPhoneCode]);
    await page.getByRole("button", { name: /with Paystack/ }).click();
  }
  await page.waitForURL(/\/dev\/pay\//);
  const reference = decodeURIComponent(new URL(page.url()).pathname.split("/").pop()!);
  const row = await one<{ order_id: string }>("select order_id from payments where reference = $1", [reference]);
  return row.order_id;
}

export async function payOnFakePaystack(page: Page) {
  await page.getByRole("button", { name: "Pay (test)" }).click();
  await page.waitForURL(/\/checkout\/confirmation/);
  await expect(page.getByTestId("confirmation-heading")).toHaveText("Order placed");
}

export async function sellerOrderId(orderId: string): Promise<string> {
  return (await one<{ id: string }>("select id from seller_orders where order_id = $1", [orderId])).id;
}
