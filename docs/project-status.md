# Project status and handover (2027-01-02)

Where Part One is today: how we got here, what was built, how data and money
move, what to decide next, and what Success has to do. This file explains; the
rules live in the other docs.

- Scope and open questions: [version-1-updates.md](version-1-updates.md). It wins where docs disagree.
- Decisions: [decisions.md](decisions.md) (D-001 to D-069).
- Running it locally, plus production notes: [local-development.md](local-development.md).
- Why live payments are blocked: [legal-requirements.md](legal-requirements.md).

---

## 1. Summary

| | |
|---|---|
| Live site | https://part-one-murex.vercel.app, built from `main` |
| Code | GitHub `s01-alt/part-one`. Work happens on `marketplace-v1`, which is merged into `main` to deploy. |
| State | v1 is built and live on an **empty** database. Pages show "coming soon" blocks until brands join. |
| Works now | Browsing, waitlist, brand applications, sign-in pages, admin and seller areas behind sign-in, webhook security |
| Waiting on keys | Email sign-in codes (Resend), the Google button, photo uploads (Supabase secret key), test checkout (Paystack `sk_test_`) |
| Not allowed yet | **Live payments.** A lawyer must first confirm how buyers' money may be held. |
| Tests | 10/10 end-to-end tests, 3/3 unit tests, type check and lint all pass |

---

## 2. How we got here (timeline)

| When | What happened |
|---|---|
| 2026-11 | First commits: Next.js app, homepage and waitlist design (D-049, D-050), Vercel Analytics. |
| 2026-11 to 12 | Whole marketplace frontend built on mock data. Backend guide written in `docs/backend/`. |
| 2026-12-26 | Owner answered a round of questions (VAT added at checkout D-054, reposts kept D-055, and more). `version-1-updates.md` became the source of truth. Google sign-in with database sessions was built (D-053). |
| 2027-01-01 | **v1 backend built** on branch `marketplace-v1`: Prisma 7 and Postgres, email codes and Google sign-in, brand applications, seller dashboard, catalogue, cart, checkout, payments through a provider interface, webhooks, orders, ledger and payouts, admin, reports, notifications. **10 end-to-end tests** written and passing (commit `d2265fd`). Pushed to GitHub. |
| 2027-01-01 | Added `npm run check:services`, a script that tests each outside service with the keys you have. |
| 2027-01-01 | End-to-end review: fixed Next.js 16 warnings by reading URL values inside `<Suspense>` on the product, brand and post pages. |
| 2027-01-02 | Merged to `main` with your approval. Created the **Supabase project** (London, eu-west-2), applied the database migrations, and made a dedicated database user. Added Vercel settings and got the production deploy working. |
| 2027-01-02 | You chose **"Stay empty, tidy it"**: no example content on the live site, with coming-soon blocks in the same layout. |
| 2027-01-02 | Created the **photos bucket**, added the Supabase upload driver, and set you as founder through `FOUNDER_EMAILS`. You picked the Google button, Resend with its test sender, and your Gmail as founder. |
| 2027-01-02 | Checked everything that doesn't need keys on the live site. Fixed photo uploads crashing the page when the key is missing (`66673e5`). |
| 2027-01-02 | A Paystack `rk_test_` key was pasted in chat. It works for API calls, but webhooks are signed with the `sk_test_` key, so the site still needs that one (section 8). |
| 2027-01-02 | Partner's answers (sent as a chat recording) applied: buyers must verify their phone before paying (D-057), manual payouts confirmed (D-059), 3 wrong code tries (D-061), **no VAT at launch** (D-070). The cart now reads the VAT rate from settings instead of a fixed 7.5%. 10/10 end-to-end tests pass. |

---

## 3. What is built

### Pages

- **Public:** home, shop (filters), brands, brand page, product page, feed (brand posts and reposts), post page, waitlist, sell (apply as a brand), cart, checkout, account (orders, saved, following, phone check), privacy, terms.
- **Seller** (`/seller`): store, products (variants and photos), posts, community (comments), orders (paid → processing → shipped → delivered), payouts (ledger and balance), referrals.
- **Admin** (`/admin`): sellers (applications: approving creates the brand and links the applicant), products, orders (refunds), payments (manual confirmation, payouts), moderation (reports), users (phone checks), settings (commission, VAT, referral cap), system (webhook log).

### Production setup (no secrets here)

| Part | Detail |
|---|---|
| Hosting | Vercel project `part-one`. Functions run in `lhr1` (London), next to the database (`vercel.json`). |
| Database | Supabase Postgres (ref `dwzaxyoddhbkbiwbceqf`, eu-west-2). The app connects through the **transaction pooler (port 6543)**; migrations use the **session pooler (port 5432)**. |
| Database user | `partone_app`, which owns all tables. Row Level Security is **on with no policies**, so Supabase's public API can read nothing; only our server can. |
| SSL | Full certificate check using Supabase's own CA certificate (`DATABASE_CA_CERT`). |
| Photos | Supabase Storage bucket `photos`: public to read, 5 MB limit, JPEG, PNG and WebP only. Uploaded by our server with the secret key. |
| Email | Resend, test sender `onboarding@resend.dev`. It can only email the account owner until a domain is verified. |
| Founder | Whoever signs in with an email in `FOUNDER_EMAILS` becomes founder automatically. |

Vercel already has these settings: `DATABASE_URL`, `DIRECT_URL`, `DATABASE_CA_CERT`, `AUTH_SECRET`, `APP_URL`, `PAYMENT_PROVIDER=paystack`, `FOUNDER_EMAILS`, `EMAIL_FROM`, `SUPABASE_URL`, `SUPABASE_BUCKET`, `STORAGE_DRIVER=supabase`.

Still missing: `RESEND_API_KEY`, `SUPABASE_SECRET_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `PAYSTACK_SECRET_KEY`.

These must **never** be set on Vercel: `ALLOW_DEMO_LOGIN`, `ALLOW_FAKE_PAYMENTS`, `ALLOW_DEV_OUTBOX`, `ALLOW_LIVE_PAYMENTS`.

---

## 4. Decisions made along the way

Recorded in [decisions.md](decisions.md). The ones from this stretch:

| # | Decision | Why |
|---|---|---|
| D-057 | **Buyers verify their phone before paying** (WhatsApp code, admin marks it verified) | Partner's answer, 2027-01-02 |
| D-058 | Stock is held at checkout, released after 60 minutes unpaid | Stops overselling |
| D-059 | Brand money goes pending → available → paid out by hand | Confirmed 2027-01-02 |
| D-060 | Payments go through a provider interface; only a verified webhook or an admin marks an order paid | Project rule |
| D-061 | 6-digit email codes, hashed, **3 wrong tries**, with rate limits | Partner's answer, 2027-01-02 |
| D-062 | Photos go through a storage interface, checked by their bytes | A renamed file can't get in |
| D-063 | Comments and reviews are never cached | Hidden comments disappear at once |
| D-064 | Demo data (local only) uses real brand names | Replace before showing anyone |
| D-065 | Production: Vercel in London plus Supabase in London, own database user, Row Level Security on with no policies, full SSL check | Speed and safety |
| D-066 | The live site starts empty, with coming-soon blocks in the same layout | Your choice, 2027-01-02 |
| D-067 | Photos use Supabase Storage's own upload API (secret key) | Simpler than S3 keys; refines D-062 |
| D-068 | Founder accounts come from `FOUNDER_EMAILS` | No manual database edit |
| D-069 | If an outside service is down or has no key, show a message instead of crashing | Sign-in email, photo upload and payment start all fail gracefully |
| D-070 | **No VAT at launch**: rate 0% by default, VAT lines hidden, can be switched on in settings | Partner's answer; turnover of about ₦20m a year is under the ₦100m exemption |

D-057, D-059 and D-061 are now approved. D-058 and D-060 to D-064 are still **Assumed**: defaults you can change (section 7).

---

## 5. How data flows

### Sign-in

```
Email:  enter email → server makes a 6-digit code → stores only HMAC(code, AUTH_SECRET)
        → Resend emails the code → user types it → server compares hashes
        (10 min expiry, 3 tries) → creates a session
Google: /api/auth/google/start → Google consent (PKCE plus a sealed state cookie)
        → /api/auth/google/callback → check the ID token (RS256 signature, issuer,
        audience, expiry, email_verified) → find or create the user by email
        → create a session
Session: random token in an httpOnly cookie; the database stores only its SHA-256.
        Founder role is added if the email is in FOUNDER_EMAILS.
```

### Becoming a brand

```
/sell form → seller_applications (pending) → admin approves
  → creates a brands row and links users.seller_brand_id → seller dashboard opens
```

### Buying (checkout to paid)

```
Cart → checkout (address, phone)
  0. Phone not verified yet? Show a P1-XXXXXX code and stop: the buyer sends it
     on WhatsApp, an admin marks it verified, the buyer taps Pay again.
  1. Check each brand delivers to that area.
  2. Load the referral link, if any; its discount is capped by settings.
  3. Price each brand's part (formulas in section 6). Rates are read from
     platform_settings and saved on the order.
  4. In one transaction: create the order, one seller_order per brand and the
     order lines; reserve stock (only if stock >= quantity); create a payment
     (status initialized).
  5. Paystack initialize → send the buyer to Paystack's page.
Paystack → POST /api/webhooks/paystack
  1. Check the HMAC-SHA512 signature over the raw body with the secret key.
     If it's wrong: log it and reply 401.
  2. Store the event once (unique provider and event key), so retries do nothing.
  3. charge.success: ask Paystack's verify API again and require the same amount,
     then markOrderPaid.
  4. charge.failed: failPayment gives the stock back.
The buyer's return from Paystack never marks an order paid.
```

### After payment

```
markOrderPaid (one transaction, safe to run twice):
  payment → success; order → paid; each seller_order → paid
  ledger: +sale (buyer_pays, pending) and −commission (pending) per brand
  referral link used_count + 1; notify the brand(s) and the buyer
Brand: paid → processing → shipped → delivered (or returned)
Buyer confirms receipt → that brand's ledger entries become available
Admin pays the brand by bank transfer → records a payout (never above the available balance)
Cancel before shipping → stock back, refund flagged; an admin refunds by hand in Paystack
```

### Who sees what

- A brand sees a buyer's name, phone and address **only for its own paid orders**, and never the buyer's email.
- Admin pages check permissions per role: founder, report_manager or developer.

---

## 6. Algorithms

**Money** (`src/lib/money.ts`). All amounts are integer kobo, calculated per brand:

```
listed      = Σ (clothing price + delivery cost) × quantity
discount    = referral % × listed (eligible items only, capped by settings)
buyer_pays  = listed − discount
commission  = round(commission rate × buyer_pays)   (delivery included, VAT not)
brand_gets  = buyer_pays − commission
vat         = round(VAT rate × buyer_pays)
total       = buyer_pays + vat                       (what the card is charged)
```

Example: a ₦20,000 item with ₦2,000 delivery, no discount and 10% commission:
- buyer_pays = ₦22,000
- commission = ₦2,200, so brand_gets = ₦19,800
- VAT is 0% at launch (D-070), so the buyer pays ₦22,000. If VAT were switched on at 7.5%, it would add ₦1,650, for ₦23,650.

**Stock reservation.** `UPDATE … SET stock = stock − qty WHERE stock >= qty` runs inside the checkout transaction, and the database has a `CHECK (stock >= 0)`, so two buyers can't both get the last item. Unpaid checkouts older than 60 minutes are released at the start of the next checkout, so no scheduled job is needed. If a payment arrives after its checkout expired, the stock is taken again; if it has sold out, founders get a "refund needed" notice.

**Webhook safety.** Four checks:
- the signature
- a unique event key
- the amount and currency (NGN) matching what we saved
- the provider matching the one that started the payment

**Rate limits on sign-in codes.** 3 codes per email and 30 per IP per 15 minutes. The IP limit is generous because Nigerian mobile networks share IPs.

**Feed ranking.** Popularity-based (D-051). The plan for a future recommendation engine is in [recommendations.md](recommendations.md).

---

## 7. Open decisions

Recommendations in brackets. Reply by number.

**Money (answer before brands sell):**
1. Final commission rate and base. [Keep 10% of the price with delivery included.]
2. What happens if a buyer never confirms receipt. [Release the money automatically 7 days after "Delivered", unless the buyer reports a problem.]
3. A return window before brands are paid (D-026). [3-day hold.]
4. Refunds when delivery is in the price (D-018, D-019). [Keep the current rules, but refund delivery too when the brand sent the wrong or faulty item.]
5. How buyers' money is held, and in whose name. [A lawyer's question; this blocks live payments.]

**Growth:**

6. A discount for following your first 3 or 5 brands. [Skip it for launch.]

**Stock hold (D-058), waiting on an answer:** the partner said "keep stock for about a few days". Today an *unpaid* checkout holds stock for 60 minutes. Does "a few days" mean unpaid checkouts (which would block other buyers for days), or how long a brand has to ship a paid order? [Keep 60 minutes for unpaid checkouts; if it's about shipping, add a "ship within N days" rule.]

**Other assumed defaults to confirm:** D-060, D-062 to D-064 (section 4). [Keep all. Add photo resizing soon. Replace real brand names in demo data before any demo.]

**Answered 2027-01-02:** D-057 (phone check blocks payment), D-059 (manual payouts), D-061 (3 tries), VAT (none at launch, D-070).

**Legal and tax:**

13. VAT: none at launch (D-070), because expected turnover (about ₦20 million a year) is under the ₦100 million exemption. Still ask an accountant whether Part One must register and file anyway, and when to switch VAT on.
14. A lawyer's review of the Terms and Privacy Policy.

---

## 8. What you need to do

**Now, to finish test mode.** Put each key in `.env.vercel-production`, never in chat:

| Key | Where to get it |
|---|---|
| `RESEND_API_KEY=re_…` | resend.com: sign up with your Gmail → API Keys → "Sending access" |
| `SUPABASE_SECRET_KEY=sb_secret_…` | Supabase → part-one → Project Settings → API Keys → Secret keys |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Cloud → new project "Part One" → Google Auth Platform → External → Web client. Redirect URI `https://part-one-murex.vercel.app/api/auth/google/callback`. Then click **Publish app**. |
| `PAYSTACK_SECRET_KEY=sk_test_…` | Paystack, Test mode → Settings → API Keys & Webhooks. On the same page, set the Test Webhook URL to `https://part-one-murex.vercel.app/api/webhooks/paystack`. |

Then tell Claude. It adds the keys to Vercel, redeploys, and tests email sign-in, Google sign-in, a photo upload and a test checkout, including the webhook marking the order paid.

**Also:**
- Roll (regenerate) the `rk_test_` key that was pasted in chat.
- Sign in with your Gmail and check that `/admin` opens.
- Answer the open decisions (section 7), starting with 1 to 4.

**Before a public launch:**
- Buy a domain. Verify it in Resend so everyone can get sign-in codes, and add it to Vercel.
- See a lawyer about holding buyers' money (#5), VAT (#13) and the Terms and Privacy Policy (#14).
- Set up a WhatsApp number for phone checks.
- Think about Supabase Pro (about $25 a month) for point-in-time backups, plus a free error tracker.
- Invite one or two friendly brands to run test orders.

---

## 9. Things to note

- **Previews fail on purpose.** Vercel builds of `marketplace-v1` (previews) have no settings, so they fail. That's the red ✗ on GitHub. Production builds from `main` succeed. To fix the previews, copy the settings to the Preview environment, ideally pointing at a separate database.
- **The build needs the database.** Pages are pre-rendered from it, so `DATABASE_URL` must be set wherever `next build` runs.
- **Migrations on production** use `DIRECT_URL` (port 5432) from `.env.vercel-production`. See local-development.md → Production.
- **`.env.vercel-production`** holds production secrets. Git ignores it (`.env*`) and Next.js doesn't load it. Don't rename it to `.env.production.local`, because Next.js would load that file.
- **Local development:** Postgres runs on port 5433, with database `partone` for development and `partone_test` for the end-to-end tests (`npm run test:e2e`).
- **Low memory:** the computer often had less than 1 GB free, and long tasks were sometimes stopped. Close browsers before builds or end-to-end runs.
- **The empty live site is intentional** (D-066). Sections fill in by themselves as brands add products.
- **Only your address can receive emails** while Resend uses the test sender. Other people sign in with Google until a domain is verified.
- **Live Paystack keys are refused by the code** unless `ALLOW_LIVE_PAYMENTS=1`. Don't set that until the lawyer says yes.
