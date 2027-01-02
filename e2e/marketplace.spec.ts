import { expect, test } from "@playwright/test";
import {
  PNG,
  addToCart,
  asDemo,
  asEmail,
  checkout,
  closeDb,
  lastPhoneCode,
  latestCode,
  one,
  payOnFakePaystack,
  requestCode,
  sellerOrderId,
  signInWithEmail,
  sql,
  uniqueEmail,
} from "./helpers";
import { hmacSha512 } from "../src/lib/payments/signature";

/**
 * Ten end-to-end journeys through the real app (production build, test
 * database, fake Paystack). They run in order and share a few things: the
 * product created in test 5 is bought in tests 8–10.
 */
test.describe.configure({ mode: "serial" });

/** Our form errors (Next.js also renders an empty role="alert" route announcer). */
const ALERT = 'p[role="alert"]';

const shared: {
  productSlug?: string;
  productName?: string;
  paidOrderId?: string;
  paidSellerOrderId?: string;
  buyerEmail?: string;
  brandBEmail?: string;
} = {};

test.afterAll(async () => {
  await closeDb();
});

test("1. waitlist sign-up is saved (once per email)", async ({ page }) => {
  const email = uniqueEmail("waitlist");
  for (let i = 0; i < 2; i++) {
    await page.goto("/waitlist");
    await page.getByLabel("Full name").fill("Wale Test");
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: /Secure my spot/ }).click();
    await expect(page.getByRole("status")).toContainText("You're in.");
    await expect(page.getByText("sign-ups are not stored")).toHaveCount(0);
  }
  const rows = await sql("select name, role from waitlist_entries where email = $1", [email]);
  expect(rows).toEqual([{ name: "Wale Test", role: "shopper" }]);
});

test("2. email-code sign-in creates one account and a hashed session", async ({ browser }) => {
  const email = uniqueEmail("signin");
  const page = await asEmail(browser, email);
  await page.goto("/account/orders");
  await expect(page).toHaveURL(/\/account\/orders/);

  const users = await sql<{ id: string }>("select id from users where email = $1", [email]);
  expect(users).toHaveLength(1);
  const cookie = (await page.context().cookies()).find((c) => c.name === "p1_session");
  expect(cookie?.value).toBeTruthy();
  // Only a hash of the session token is stored, never the token itself.
  const sessions = await sql<{ token_hash: Buffer }>("select token_hash from sessions where user_id = $1", [users[0].id]);
  expect(sessions.length).toBeGreaterThan(0);
  expect(sessions[0].token_hash).toHaveLength(32); // a SHA-256 hash
  expect(sessions.map((s) => s.token_hash.toString("hex"))).not.toContain(cookie!.value);
  expect(sessions.map((s) => s.token_hash.toString("utf8"))).not.toContain(cookie!.value);
  // Codes are stored hashed too.
  const codes = await sql<{ code_hash: string }>("select code_hash from email_codes where email = $1", [email]);
  expect(codes[0].code_hash).toMatch(/^[0-9a-f]{64}$/);

  // Signing in again with the same email reuses the same account.
  const again = await asEmail(browser, email);
  await again.goto("/account/orders");
  expect(await sql("select id from users where email = $1", [email])).toHaveLength(1);
});

test("3. wrong codes are limited to 3 tries, and code requests are rate-limited", async ({ page }) => {
  const email = uniqueEmail("limits");
  await requestCode(page, email);
  const right = latestCode(email);
  const wrong = right === "000000" ? "111111" : "000000";
  for (let i = 1; i <= 3; i++) {
    await page.getByLabel("Sign-in code").fill(wrong);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.locator(ALERT)).toContainText(i < 3 ? `${3 - i} ${3 - i === 1 ? "try" : "tries"} left` : "Too many wrong tries");
  }
  // Even the right code no longer works.
  await page.getByLabel("Sign-in code").fill(right);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator(ALERT)).toContainText("Too many wrong tries");
  expect(await sql("select id from users where email = $1", [email])).toHaveLength(0);

  // 3 codes per email per 15 minutes: the 4th request is refused.
  await page.getByRole("button", { name: "Send a new code" }).click();
  await expect(page.locator(ALERT)).toHaveCount(0);
  await page.getByRole("button", { name: "Send a new code" }).click();
  await expect(page.locator(ALERT)).toHaveCount(0);
  await page.getByRole("button", { name: "Send a new code" }).click();
  await expect(page.locator(ALERT)).toContainText("Too many codes requested");
});

test("4. brand application → founder approves → brand dashboard opens", async ({ browser }) => {
  const email = uniqueEmail("brandb");
  shared.brandBEmail = email;
  const applicant = await asEmail(browser, email);
  await applicant.goto("/sell/apply");
  await applicant.getByLabel("Brand name").fill("E2E Threads");
  await applicant.getByLabel("Where you are based (area, Lagos)").fill("Yaba");
  await applicant.getByLabel("Your name").fill("Bola Test");
  await applicant.getByLabel("Phone").fill("08099998888");
  await applicant.getByLabel("Instagram handle").fill("@e2ethreads");
  await applicant.getByLabel("About your brand").fill("Small-batch streetwear made in Yaba.");
  await applicant.getByLabel("Yaba").check();
  await applicant.getByLabel("Link to photos of your products").fill("https://example.com/lookbook");
  await applicant.getByRole("checkbox", { name: /original designs/ }).check();
  await applicant.getByRole("button", { name: "Submit application" }).click();
  await expect(applicant.getByTestId("application-status")).toContainText("Pending");

  const founder = await asDemo(browser, "usr_founder");
  await founder.goto("/admin/sellers");
  const card = founder.getByTestId("application-card").filter({ hasText: "E2E Threads" });
  await card.getByRole("button", { name: "Approve" }).click();
  await card.getByRole("button", { name: "Confirm" }).click();
  await expect(card.getByText("Approved", { exact: true }).first()).toBeVisible();

  const brand = await one<{ id: string; status: string }>("select id, status from brands where name = 'E2E Threads'");
  expect(brand.status).toBe("approved");
  const user = await one<{ seller_brand_id: string }>("select seller_brand_id from users where email = $1", [email]);
  expect(user.seller_brand_id).toBe(brand.id);

  await applicant.goto("/seller");
  await expect(applicant).toHaveURL(/\/seller$/);
  await expect(applicant.getByRole("navigation", { name: "Seller" })).toBeVisible();
});

test("5. a brand creates a product with a photo and it appears in the shop", async ({ browser }) => {
  const seller = await asDemo(browser, "usr_seller");
  const name = `E2E Tee ${Date.now().toString(36)}`;
  await seller.goto("/seller/products/new");
  await seller.getByLabel("Product name").fill(name);
  await seller.getByLabel("Description").fill("Heavyweight cotton tee for the end-to-end test.");
  await seller.getByLabel("Clothing price (₦)").fill("23000");
  await seller.getByLabel("Delivery cost (₦)").fill("2000");
  await seller.getByLabel("Stock for Black M").fill("10");
  await seller.getByLabel("Add product photos").setInputFiles(PNG);
  await seller.getByRole("button", { name: "Create product" }).click();
  await seller.waitForURL(/\/seller\/products\/prd_/);

  const product = await one<{ slug: string; clothing_price: number; delivery_cost: number }>(
    "select slug, clothing_price, delivery_cost from products where name = $1",
    [name],
  );
  expect(product.clothing_price).toBe(2_300_000); // kobo
  expect(product.delivery_cost).toBe(200_000);
  const images = await sql<{ url: string }>("select url from product_images pi join products p on p.id = pi.product_id where p.name = $1", [name]);
  expect(images).toHaveLength(1);
  shared.productSlug = product.slug;
  shared.productName = name;

  const shopper = await (await browser.newContext()).newPage();
  await shopper.goto(`/products/${product.slug}`);
  await expect(shopper.getByRole("heading", { name })).toBeVisible();
  await expect(shopper.getByText("₦25,000").first()).toBeVisible(); // one price: clothing + delivery
  const photo = await shopper.request.get(images[0].url);
  expect(photo.status()).toBe(200);
  expect(photo.headers()["content-type"]).toBe("image/png");
  await shopper.goto("/shop?sort=new");
  await expect(shopper.getByText(name).first()).toBeVisible();
});

test("6. brand post reaches followers; like, comment, brand hides the comment", async ({ browser }) => {
  const seller = await asDemo(browser, "usr_seller");
  const caption = `New drop ${Date.now().toString(36)}`;
  await seller.goto("/seller/posts");
  await seller.getByLabel("Photo").setInputFiles(PNG);
  await seller.getByLabel("Links to product").selectOption({ label: shared.productName! });
  await seller.getByLabel("Caption").fill(caption);
  await seller.getByRole("button", { name: "Post", exact: true }).click();
  await expect(seller.getByText(caption)).toBeVisible();

  const fan = await asEmail(browser, uniqueEmail("fan"));
  await fan.goto("/brands/severe-nature");
  await expect(fan.getByRole("button", { name: "Report this brand" })).toBeVisible(); // signed-in part has streamed in
  await fan.waitForLoadState("networkidle");
  await fan.getByRole("button", { name: "Follow" }).click();
  await expect(fan.getByRole("button", { name: "Following" })).toBeVisible();
  await fan.goto("/feed");
  const post = fan.getByTestId("post-card").filter({ hasText: caption });
  await expect(post).toBeVisible();
  await fan.waitForLoadState("networkidle");
  await expect(post.getByRole("link", { name: `Shop ${shared.productName}` })).toHaveAttribute("href", `/products/${shared.productSlug}`);
  await post.getByRole("button", { name: /Like/ }).click();
  await expect(post.getByRole("button", { name: /Unlike/ })).toBeVisible();
  const postRow = await one<{ id: string; like_count: number }>("select id, like_count from brand_posts where caption = $1", [caption]);
  await expect.poll(async () => (await one<{ like_count: number }>("select like_count from brand_posts where id = $1", [postRow.id])).like_count).toBe(1);

  const comment = `Love this ${Date.now().toString(36)}`;
  await fan.goto(`/posts/${postRow.id}`);
  await fan.getByLabel(/Comment as/).fill(comment);
  await fan.getByRole("button", { name: "Post comment" }).click();
  await expect(fan.getByTestId("post-comment").filter({ hasText: comment })).toBeVisible();

  await seller.goto("/seller/posts");
  const row = seller.getByTestId("seller-post-comment").filter({ hasText: comment });
  await row.getByRole("button", { name: "Hide" }).click();
  await expect(row.getByRole("button", { name: "Show" })).toBeVisible();
  await fan.goto(`/posts/${postRow.id}`);
  await expect(fan.getByRole("heading", { name: "Comments" })).toBeVisible();
  await expect(fan.getByText(comment)).toHaveCount(0);
});

test("7. delivery areas: the product page warns and checkout blocks", async ({ browser }) => {
  const buyer = await asEmail(browser, uniqueEmail("area"));
  await buyer.goto(`/products/${shared.productSlug}`);
  await buyer.getByLabel("Deliver to (Lagos)").selectOption("Ikorodu");
  await expect(buyer.getByRole("status").filter({ hasText: "doesn't deliver to Ikorodu" })).toBeVisible();
  await addToCart(buyer, shared.productSlug!);
  await buyer.goto("/checkout");
  await buyer.getByLabel("Area (Lagos)").selectOption("Ikorodu");
  await expect(buyer.locator(ALERT)).toContainText("Severe Nature doesn't deliver to Ikorodu");
  await expect(buyer.getByRole("button", { name: /with Paystack/ })).toBeDisabled();
  await buyer.getByLabel("Area (Lagos)").selectOption("Yaba");
  await expect(buyer.getByRole("button", { name: /with Paystack/ })).toBeEnabled();
});

test("8. full order: pay → webhook → brand ships → buyer confirms → money released → review", async ({ browser }) => {
  const email = uniqueEmail("buyer");
  shared.buyerEmail = email;
  const buyer = await asEmail(browser, email);
  await addToCart(buyer, shared.productSlug!);
  const orderId = await checkout(buyer);
  expect(lastPhoneCode).toMatch(/^P1-\d{6}$/); // a new buyer verified their phone before paying
  await payOnFakePaystack(buyer);

  const order = await one<{ payment_status: string; total: number; vat_rate_bps: number }>(
    "select payment_status, total, vat_rate_bps from orders where id = $1",
    [orderId],
  );
  expect(order.payment_status).toBe("success");
  expect(order.vat_rate_bps).toBe(0); // no VAT at launch (D-070)
  expect(order.total).toBe(2_500_000);
  const soId = await sellerOrderId(orderId);
  shared.paidOrderId = orderId;
  shared.paidSellerOrderId = soId;

  const seller = await asDemo(browser, "usr_seller");
  await seller.goto(`/seller/orders/${soId}`);
  await expect(seller.getByText("E2E Buyer")).toBeVisible();
  await expect(seller.getByTestId("buyer-phone")).toHaveText("+2348031234567");
  expect(await seller.content()).not.toContain(email); // brands never see the buyer's email
  for (const step of ["Start processing", "Mark as shipped", "Mark as delivered"]) {
    await seller.getByRole("button", { name: step }).click();
    await expect(seller.getByRole("button", { name: step })).toHaveCount(0);
  }
  await expect(seller.getByText("Current status:")).toContainText("Delivered");
  const pending = await sql<{ state: string }>("select state from ledger_entries where seller_order_id = $1", [soId]);
  expect(pending.map((e) => e.state)).toEqual(["pending", "pending"]);

  await buyer.goto(`/account/orders/${orderId}`);
  await buyer.getByRole("button", { name: "I received this order" }).click();
  await expect(buyer.getByText(/You confirmed receipt/)).toBeVisible();
  const released = await sql<{ type: string; amount: number; state: string }>(
    "select type, amount, state from ledger_entries where seller_order_id = $1 order by type",
    [soId],
  );
  expect(released).toEqual([
    { type: "commission", amount: -250_000, state: "available" },
    { type: "sale", amount: 2_500_000, state: "available" },
  ]);

  const reviewText = `Fits great ${Date.now().toString(36)}`;
  await buyer.getByRole("button", { name: "Review this item" }).click();
  await buyer.getByRole("radio", { name: "4 stars" }).click();
  await buyer.getByLabel("Review").fill(reviewText);
  await buyer.getByRole("button", { name: "Post review" }).click();
  await expect(buyer.getByText("Thanks — your review is posted.")).toBeVisible();
  await expect(buyer.getByRole("button", { name: "Review this item" })).toHaveCount(0);
  await buyer.goto(`/products/${shared.productSlug}`);
  await expect(buyer.getByText(reviewText)).toBeVisible();
});

test("9. referral link: ₦25,000 at 10% off → buyer pays ₦22,500, commission ₦2,250, brand gets ₦20,250", async ({ browser }) => {
  const founder = await asDemo(browser, "usr_founder");
  await founder.goto("/admin/settings");
  await founder.getByLabel("VAT added at checkout (%)").fill("0"); // no VAT at launch (D-070)
  await founder.getByRole("button", { name: "Save settings" }).click();
  await expect(founder.getByRole("status")).toBeVisible();
  await expect.poll(async () => (await one<{ vat_rate_bps: number }>("select vat_rate_bps from platform_settings")).vat_rate_bps).toBe(0);

  try {
    const code = `E2E${Date.now().toString(36).toUpperCase().slice(-5)}`;
    const seller = await asDemo(browser, "usr_seller");
    await seller.goto("/seller/referrals");
    await seller.getByLabel("Discount (%)").fill("10");
    await seller.getByLabel("How many purchases").fill("5");
    await seller.getByLabel("Code (optional)").fill(code);
    await seller.getByRole("checkbox", { name: shared.productName! }).check();
    await seller.getByLabel("Example product").selectOption({ label: shared.productName! });
    await expect(seller.getByTestId("referral-brand-gets")).toHaveText("₦20,250"); // shown before turning it on
    await seller.getByRole("checkbox", { name: /seen what I keep/ }).check();
    await seller.getByRole("button", { name: "Create link" }).click();
    await expect(seller.getByTestId("referral-url").filter({ hasText: `/r/${code}` })).toBeVisible();

    const buyer = await asEmail(browser, uniqueEmail("referred"));
    await buyer.goto(`/r/${code}`);
    await expect(buyer).toHaveURL(/\/brands\/severe-nature/);
    // Clicks don't count against the limit; purchases do.
    expect((await one<{ used_count: number }>("select used_count from referral_links where code = $1", [code])).used_count).toBe(0);

    await addToCart(buyer, shared.productSlug!);
    await buyer.goto("/checkout");
    await expect(buyer.getByTestId("checkout-discount")).toHaveText("₦2,500");
    await expect(buyer.getByTestId("checkout-buyer-pays")).toHaveText("₦22,500");
    await expect(buyer.getByTestId("checkout-total")).toHaveText("₦22,500");
    const orderId = await checkout(buyer);
    await payOnFakePaystack(buyer);

    const so = await one<{ discount: number; buyer_pays: number; commission: number; brand_gets: number; vat: number; commission_rate_bps: number }>(
      "select discount, buyer_pays, commission, brand_gets, vat, commission_rate_bps from seller_orders where order_id = $1",
      [orderId],
    );
    expect(so).toEqual({ discount: 250_000, buyer_pays: 2_250_000, commission: 225_000, brand_gets: 2_025_000, vat: 0, commission_rate_bps: 1000 });
    expect((await one<{ used_count: number }>("select used_count from referral_links where code = $1", [code])).used_count).toBe(1);

    await seller.goto(`/seller/orders/${await sellerOrderId(orderId)}`);
    await expect(seller.getByText("−₦2,250")).toBeVisible();
    await expect(seller.getByText("₦20,250", { exact: true })).toBeVisible();
  } finally {
    await founder.goto("/admin/settings");
    await founder.getByLabel("VAT added at checkout (%)").fill("0");
    await founder.getByRole("button", { name: "Save settings" }).click();
    await expect.poll(async () => (await one<{ vat_rate_bps: number }>("select vat_rate_bps from platform_settings")).vat_rate_bps).toBe(0);
  }
});

test("10. security: brands and buyers only see their own orders; forged webhooks and redirects don't mark paid", async ({ browser, request }) => {
  // Another brand can't open Severe Nature's order, or see the buyer's details.
  const brandB = await asEmail(browser, shared.brandBEmail!);
  await brandB.goto(`/seller/orders/${shared.paidSellerOrderId}`);
  await expect(brandB.getByRole("heading", { name: "This page sold out" })).toBeVisible();
  expect(await brandB.content()).not.toContain("E2E Buyer");
  await brandB.goto("/seller/orders");
  expect(await brandB.content()).not.toContain("E2E Buyer");

  // Another buyer can't open someone else's order.
  const otherBuyer = await asEmail(browser, uniqueEmail("other"));
  await otherBuyer.goto(`/account/orders/${shared.paidOrderId}`);
  await expect(otherBuyer.getByRole("heading", { name: "This page sold out" })).toBeVisible();

  // Start an order but don't pay.
  const buyer = await asEmail(browser, uniqueEmail("unpaid"));
  await addToCart(buyer, shared.productSlug!);
  const orderId = await checkout(buyer);
  const payment = await one<{ reference: string; amount: number }>("select reference, amount from payments where order_id = $1", [orderId]);

  // The browser redirect alone never marks an order paid.
  await buyer.goto(`/checkout/confirmation?order=${orderId}`);
  await expect(buyer.getByTestId("confirmation-heading")).toHaveText("Waiting for payment");

  // A webhook with a forged signature is rejected.
  const body = JSON.stringify({ event: "charge.success", data: { reference: payment.reference, amount: payment.amount, currency: "NGN", status: "success" } });
  const forged = await request.post("/api/webhooks/fake", { data: body, headers: { "content-type": "application/json", "x-paystack-signature": hmacSha512("wrong-secret", body) } });
  expect(forged.status()).toBe(401);
  // So is a correctly signed one for the wrong amount.
  const cheap = JSON.stringify({ event: "charge.success", data: { reference: payment.reference, amount: 100, currency: "NGN", status: "success" } });
  const underpaid = await request.post("/api/webhooks/fake", { data: cheap, headers: { "content-type": "application/json", "x-paystack-signature": hmacSha512("e2e-fake-paystack-secret", cheap) } });
  expect(underpaid.ok()).toBe(false);
  // Paystack's own endpoint refuses unsigned calls too.
  const unsigned = await request.post("/api/webhooks/paystack", { data: body, headers: { "content-type": "application/json" } });
  expect(unsigned.status()).toBe(401);

  const order = await one<{ payment_status: string }>("select payment_status from orders where id = $1", [orderId]);
  expect(order.payment_status).toBe("pending");
  const so = await one<{ id: string; status: string }>("select id, status from seller_orders where order_id = $1", [orderId]);
  expect(so.status).toBe("pending_payment");
  // The brand can't see an unpaid order.
  const seller = await asDemo(browser, "usr_seller");
  await seller.goto(`/seller/orders/${so.id}`);
  await expect(seller.getByRole("heading", { name: "This page sold out" })).toBeVisible();

  // Signed-out visitors can't reach dashboards.
  const anon = await (await browser.newContext()).newPage();
  await anon.goto("/seller/orders");
  await expect(anon).toHaveURL(/\/login/);
  await anon.goto("/admin/orders");
  await expect(anon).toHaveURL(/\/login/);
  void signInWithEmail;
});
