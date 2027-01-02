# Decision log

> **2026-12-26:** decisions changed in [`version-1-updates.md`](version-1-updates.md). Where the two disagree, that file wins.

Status key: **Approved** (owner decided) · **Assumed** (frontend uses a default
until the owner decides — easy to change) · **Open** (needs an answer before the
backend is built) · **Proposed** (engineering proposal awaiting approval).

Sources: MVP Backend Brief, PRD v1.0, and owner answers in chat on 2026-11-25.

## Product and scope

| ID | Decision | Status | Notes |
|---|---|---|---|
| D-001 | Infrastructure must be **platform-independent** (no vendor-locked auth, storage or database). | Approved | Rules out Supabase/Firebase-style bundles. |
| D-002 | **v1 = 2015-era Instagram + Amazon, clothing only**: brand photo posts plus a multi-seller shop. Photos only; video comes later. Launch in Lagos. | Approved (2026-12-26) | Was "v2 = TikTok-style content". See version-1-updates.md. |
| D-003 | Product **social features stay in v1**: like, save, repost (global feed), share, comment, follow brand. | Approved | No user profiles, user posts, DMs or user-following. |
| D-004 | **Brand referral links with discounts are in v1** (brand-owned link, brand sets discount ≤ 10%, eligible products and buyer limit; counts completed purchases). No bundles. | Approved (2026-12-26) | Was "no discounts". Cut first if time runs out. |
| D-005 | **Brand photo posts are in v1**; video is later. | Approved (2026-12-26) | Was "promotions/content move to v2". |
| D-006 | **Email only for sign-in codes** (6-digit code via Resend). All other notifications are in-app. | Approved (2026-12-26) | Was "no email in v1". |
| D-007 | **Frontend stack** per PRD: Next.js (16), React (19), TypeScript, Tailwind (4), shadcn/ui, Zustand. TanStack Query is added when the API exists. | Approved (PRD) | |
| D-008 | Product **availability filter**: unavailable products never appear in the marketplace (PRD §5), so "availability" is implemented as *size/colour filters only match in-stock variants*. | Assumed | Confirm or describe the intended filter. |

## Orders, money and fulfilment

| ID | Decision | Status | Notes |
|---|---|---|---|
| D-010 | **Sellers handle shipping** and update status. | Approved | |
| D-011 | **Delivery price is included in the listed price.** Store clothing price and delivery cost as separate fields; the shopper sees one price. | Approved (2026-12-26) | Was "flat fee per seller order". |
| D-012 | **Commission base: 10% of what the buyer pays, delivery included.** Leading option, not final. | Leading option (2026-12-26) | Was "items only". See D-022. |
| D-013 | **VAT is added on top** of the price at checkout. | Approved | |
| D-014 | VAT base: **items only** (not delivery fee); collected and remitted by Part One. | Assumed | Needs an accountant's confirmation. |
| D-015 | **Stock is not reserved** in cart/checkout. It is decremented only when payment is confirmed (webhook). | Approved | |
| D-016 | **Oversell** (two people pay for the last unit): the later payment's affected line is **automatically refunded** in full. | Assumed | Terms draft has a placeholder. |
| D-017 | **Only customers can cancel.** | Approved | Sellers who can't fulfil contact Part One (admin refunds). |
| D-018 | Cancellation window: **before the seller marks Shipped**; full refund for that seller order **including delivery fee**. | Assumed | |
| D-019 | **Refunds exclude the delivery fee**; the fee goes back to (stays with) the seller. Customer receives item price + VAT. | Approved | |
| D-020 | On refund, Part One **reverses its commission** on the refunded items. | Assumed | Seller loses items − commission; platform loses commission; VAT returned. |
| D-021 | **Chargebacks** are debited from the seller's balance (negative balance carried forward). | Assumed | In Terms draft. |
| D-022 | Commission is **configurable**, stored per order. Leading option: **10% of buyer_pays** (listed price − discount, delivery included). | Approved / Open (final rate and base) | buyer_pays = listed − discount; commission = 10% × buyer_pays; brand_gets = buyer_pays − commission. |
| D-023 | Seller money is released **after the buyer confirms receipt**, not when the seller marks Delivered. | Approved (2026-12-26) | Open: what happens if the buyer never confirms. |
| D-024 | **Payouts are manual at first.** No automatic payouts. | Approved (2026-12-26) | Was "immediate, ₦50k minimum". |
| D-025 | No automatic payout job in v1; an admin pays out by hand. | Approved (2026-12-26) | Was "automatic at ₦50k". |
| D-026 | A **return window** after delivery before earnings are released. | Open | Today earnings release on Delivered — a refund after payout creates a negative balance. Recommend a 3–7 day hold. |

## Accounts and access

| ID | Decision | Status | Notes |
|---|---|---|---|
| D-030 | **One login per brand.** | Approved | |
| D-031 | Brand login method: **Google**, and a brand login is a normal user account linked to the brand (`users.seller_brand_id`), so the same person can also shop. | Assumed | Confirm; alternative is a separate seller account type. |
| D-032 | Reviews only after the order is **Delivered** ("delivered means purchased"). | Approved | |
| D-033 | Admin roles: **Founder** (all), **Report Manager** (moderation + products), **Developer** (system, read payments, orders). | Approved (roles) / Assumed (exact permissions) | Matrix in auth-and-rbac.md. |

## Engineering

| ID | Decision | Status | Notes |
|---|---|---|---|
| D-040 | **Backend stays in the Next.js app.** No separate NestJS service. | Approved (2026-12-26) | backend/architecture.md is out of date on this point. |
| D-041 | Repo layout: Next.js app at the **repo root** (matches the existing GitHub repo and its Vercel deployment), `docs/` alongside. Backend location (sub-folder vs separate repo) decided with the stack. | Approved (2026-11-25) | |
| D-042 | Commit policy: the assistant commits on a **feature branch** (`marketplace-v1`) and **never pushes** without explicit approval. | Assumed | Owner asked for the merge with GitHub, which required commits. |
| D-044 | GitHub repo `s01-alt/part-one` (`main`) is the source of truth; it appears to deploy `part1.africa` via Vercel (Vercel Analytics, `metadataBase`). Pushing to `main` likely redeploys production. | Observed (2026-11-25) | Confirm hosting. Frontend hosting on Vercel is the owner's existing choice; D-001 applies to backend services. |
| D-045 | Pre-launch **waitlist** (`/waitlist`, header bar, home section) kept from the GitHub repo, where it was a front-end placeholder that was not in use. It now posts to a server action that validates but **does not store** until a backend/table exists. | Open | Needs storage before the site relies on it (see database.md `waitlist_entries`). |
| D-046 | Visual language from `docs/design/homepage-inspo.png`, applied with restraint: ink black + warm off-white, condensed uppercase headings, italic **PART 1** wordmark. **Lime (`#C6F135`) only on the main action button and the "1" in the logo** — not on fills, ticks or badges. | Superseded by D-049/D-050 | Lime is now also used for hero accents, icons and the cart badge. |
| D-047 | Design principles (Apple-style): one idea per section, short headlines, generous white space, no eyebrow labels, products/photography carry the page (no slogan or icon rows), few borders and cards, no repeated calls to action. Home = hero → shop by style → new drops → brands → waitlist. | Superseded by D-049/D-050 (2026-11-25); "no eyebrow labels" still applies | Removed: launching-soon bar, trust row, values row, "Stay in the loop", sell banner, second product grid, mixed-font brand strip. |
| D-048 | **Only brands create content.** There is no creator or user-post role, in v1 or v2. Customers interact only: like, save, repost, share, comment. The waitlist offers Shopper and Brand only; v2 posts belong to a brand (`brand_id`). | Approved (2026-11-25) | Removed the "Creator" option inherited from the GitHub waitlist. |
| D-049 | **Homepage matches `docs/design/homepage-inspo.png` closely** (owner request 2026-11-25): two-tone headline (no label above it), outlined second button, trust row, shop-by-style tiles with overlaid labels, dark mixed-type brand band, boxed "Trending pieces" cards, values row + "Stay in the loop" (links to the waitlist; no email newsletter, per no-email rule), footer with "We accept". Lime also used on hero accents, icons and the cart badge. | Approved (2026-11-25) | Supersedes D-047 for the homepage and the D-046 lime limit. Kept our nav (no Discover/Collections/About/Blog pages exist), placeholder art instead of photos, payment names as text (no card-network logos), no social icons (no accounts known), and truthful copy (e.g. "Nationwide delivery" not "Fast delivery"). |
| D-050 | **One design across the whole app**, taken from the homepage (owner request 2026-11-25): public pages open with a dark ink title band (`PageHero`: condensed uppercase title + one plain line); section titles use `SectionHeader` (title + "View all →"); every product grid uses the boxed white card; cards and panels are white boxes with a soft shadow and hairline ring (no heavy borders); solid and outline buttons have bold uppercase labels; dashboards use the same headings and cards. **Rules:** no small text or labels above headings (eyebrows), no decorative "AI" styling (gradient text, filler slogans, ornamental badges, invented stats), copy states only what v1 really does. | Approved (2026-11-25) | Components: `src/components/site/page-hero.tsx`, `product-card.tsx`, `app/page-parts.tsx`, `ui/button.tsx`. |
| D-051 | **Community feed is ranked by product popularity** (owner request 2026-12-05). Score = likes×3 + saves×4 + reposts×4 + shares×3 + comments×2 + units sold×8 (cancelled/refunded excluded). Ties go to the newer repost; the same product is never shown twice in a row. | Approved (2026-12-05) | `src/lib/data/popularity.ts`, `account.listRepostFeed`. Weights are a first guess (recommendations.md §2). |
| D-052 | **Mock brands use real Nigerian brand names** (owner request 2026-12-05): Severe Nature, Lagos Space Programme, Motherlan, Vivendii, Wafflesncream, Kenneth Ize, Cutesaint, Orange Culture. Products, prices, ratings, reviews and follower counts are still invented; social handles are left empty. | Approved (2026-12-05) | Do not show this publicly without each brand's permission. |
| D-053 | **Real Google sign-in, built in the Next.js app for now** (owner approval 2026-12-05). Route handlers `/api/auth/google/start` and `/callback` follow docs/backend/auth-and-rbac.md (PKCE, state, ID-token signature check with Node crypto, no auth library). Users, Google accounts and hashed sessions live in Postgres through **Prisma 7** (+ `@prisma/adapter-pg`, `pg`); the database is a **Supabase project used as plain Postgres** (no Supabase Auth or SDK, so D-001 holds). `FOUNDER_EMAILS` makes listed emails Founder admins on first sign-in. Demo accounts only work when `ALLOW_DEMO_LOGIN=1`. | Approved (2026-12-05) | Moves into the API when D-040 is built; tables and cookie stay the same. Supabase project still to be chosen/created. |
| D-054 | **VAT (7.5%) is added at checkout** on top of the listed price (which includes delivery). Commission is not charged on VAT. | Superseded by D-070 (2027-01-02) | Owner answer to the VAT open question. `src/lib/money.ts`. |
| D-055 | **Customer reposts stay** alongside brand posts, and shoppers can **invite friends** with a share link. Invites carry no personal data; tracking who invited whom needs the backend. | Approved (2026-12-26) | Owner answer to the reposts open question. `components/feed/invite-button.tsx`. |
| D-056 | Home "Trending pieces" uses the popularity score (D-051) until the time-decayed trending score exists. | Approved (2026-12-26) | `catalog.listTrendingProducts`. |
| D-057 | **Buyers must verify their phone before they pay** (changed 2027-01-02). At checkout, an unverified number gets a `P1-XXXXXX` code instead of a payment: the buyer sends it on WhatsApp, an admin marks it verified (Admin → Users → Phone checks), and the buyer taps Pay again (the cart is kept). No order or stock hold is created until then. | Approved (2027-01-02) | Partner's answer: "buyers must verify their phone numbers". Was: verification did not block checkout. Slows a buyer's first order by up to a day until the WhatsApp number and quick admin replies are in place. |
| D-058 | **Stock is reserved at checkout** (conditional decrement in one transaction) and released if payment fails or the order is still unpaid after 60 minutes. | Assumed (2027-01-01) | Prevents overselling. Expired orders are released at the start of each new checkout (no cron needed yet). |
| D-059 | **Brand money: pending → available → paid out.** A paid sale adds a pending sale (+) and commission (−) ledger entry; the buyer confirming receipt makes them available; an admin records each manual bank payout (never above the available balance). Refunds are recorded by an admin and the money is returned by hand from Paystack. | Approved (2027-01-02) | Follows D-023/D-024. No automatic transfers. What happens when a buyer never confirms is still open. |
| D-060 | **Payments go through a provider interface.** `paystack` (test keys only; live keys refused unless `ALLOW_LIVE_PAYMENTS=1`) or `fake` (local dev and end-to-end tests: `/dev/pay/[reference]` sends a signed webhook to the real webhook route). Orders are marked paid only by `markOrderPaid`, called from a verified, amount-checked webhook or a founder's manual confirmation. | Assumed (2027-01-01) | The browser redirect never marks paid (end-to-end test 10). |
| D-061 | **Email sign-in uses 6-digit codes**, HMAC-hashed with `AUTH_SECRET`, 10-minute expiry, **3 wrong tries** (was 5), 3 codes per email and 30 per IP per 15 minutes (`AUTH_CODES_PER_IP`). Emails go through Resend; without a key, development writes them to `.dev-mail/outbox.jsonl`. | Approved (2027-01-02) | The per-IP limit is generous because Nigerian mobile networks share IPs (carrier-grade NAT). |
| D-062 | **Photos are stored through a storage interface**: local `.uploads/` in development, any S3-compatible store (Supabase Storage, Cloudflare R2) in production. Files are checked by their bytes (JPEG/PNG/WebP), 5 MB max, 5 per product. | Assumed (2027-01-01) | No image resizing yet. |
| D-063 | **Comments and reviews are read fresh on every request**, not cached, so a comment a brand hides (or a review Part One removes) disappears at once. The rest of the catalogue stays cached for minutes and is refreshed by cache tags. | Assumed (2027-01-01) | Cached pages can lag briefly after a change, especially right after a restart. |
| D-064 | **Seeded demo data** (`npm run db:seed`) comes from `src/lib/mock/*`: 8 brands (real names, D-052), 28 products, 6 orders, demo users. `SEED_RESET=1` empties a local database first and refuses non-local hosts. | Assumed (2027-01-01) | Replace real brand names before going public. |
| D-065 | **Production hosting:** Vercel functions in `lhr1` (London) and Supabase Postgres in eu-west-2 (London). The app connects as its own role `partone_app` (owns the tables) through the transaction pooler (6543); migrations use the session pooler (5432). Row Level Security is on for every table with no policies, so Supabase's public API reads nothing. SSL is fully verified with Supabase's CA (`DATABASE_CA_CERT`). | Approved (2027-01-02) | Owner said "just do it yourself". Details in `local-development.md` → Production. |
| D-066 | **The live site starts empty**: no example content; empty sections show coming-soon blocks (`ComingSoon`) in the same layout, with waitlist and "Sell on Part One" buttons. | Approved (2027-01-02) | Owner chose "Stay empty, tidy it". |
| D-067 | **Production photos use Supabase Storage's own upload API** (`STORAGE_DRIVER=supabase`, secret key, public bucket `photos`: 5 MB, JPEG/PNG/WebP). The S3 driver stays for other stores. | Approved (2027-01-02) | Refines D-062. Simpler than creating S3 access keys. |
| D-068 | **Founder accounts come from `FOUNDER_EMAILS`**: signing in (code or Google) with a listed email sets `admin_role = founder`. | Approved (2027-01-02) | Owner chose their Gmail. No manual database edits. |
| D-069 | **Outside services fail gracefully**: if the sign-in email, a photo upload or starting a payment fails (no key, outage), the user sees a plain message and the error is logged; pages never crash. Sign-in email uses Resend's test sender until a domain is verified. | Approved (2027-01-02) | Lets the site run before every key exists. |
| D-070 | **No VAT at launch.** The VAT rate setting defaults to 0% (migration `20270102120000_vat_default_zero`); checkout, cart and order pages hide the VAT line when it is 0, and the Terms say VAT is not charged. VAT can be switched on later in Admin → Settings without code changes; each order still saves its rate. | Approved (2027-01-02) | Partner: "start without it for now, add it later". Expected turnover about ₦20 million a year, far under the ₦100 million VAT exemption limit in the 2025 tax acts (`legal-requirements.md`). Confirm with an accountant. Supersedes D-054. |
| D-043 | Mock auth (`p1_mock_session` cookie) is for UI development only and must be removed before any deployment. | Approved (engineering safety) | Since D-053 the mock cookie is ignored unless `ALLOW_DEMO_LOGIN=1`. |
