# Part One: updates for Claude Code

Last updated: 2026-12-26

Save this file as `docs/version-1-updates.md` in the Part One repo. It records decisions made after `docs/decisions.md` was last edited. **Where the two disagree, this file wins.**

## How to work

- Success is the developer and wants to learn. Explain each step and guide him through writing the code. Write it for him only when he asks.
- Start from the `marketplace-v1` branch, not `main`. It holds the Google sign-in, Prisma and the current design.
- Before starting, run `git status` and check for local work that isn't on GitHub. Don't overwrite it.
- Read `AGENTS.md` first. This is Next.js 16, so check the bundled docs in `node_modules/next/dist/docs/`.
- Follow the design rules in `docs/decisions.md` (D-049, D-050).
- Don't push or merge without Success's approval.
- Never commit secrets. Add new variable names to `.env.example`.

First task: update `docs/decisions.md` using the table in "Decisions that changed".

## What version 1 is

2015-era Instagram plus Amazon, only for clothing. Photos only, no video. Launching in Lagos. Target: 5 days, at the lowest possible cost.

## Current state

Updated 2027-01-01. All five build-order steps are built on `marketplace-v1` and covered by 10 end-to-end tests (`npm run test:e2e`, see `docs/local-development.md`).

- Everything reads and writes Postgres through Prisma. `src/lib/mock/*` is only used by the seed script (`npm run db:seed`).
- Sign-in: Google (needs keys) and 6-digit email codes (needs a Resend key in production). Demo login stays behind `ALLOW_DEMO_LOGIN`.
- Waitlist sign-ups are saved (`waitlist_entries`).
- Payments: Paystack **test mode** behind a provider interface, plus a fake provider for development. No live payments.
- Photos: local folder in development; an S3-compatible bucket is needed in production.
- Engineering decisions D-057 to D-064: D-057, D-059 and D-061 were answered on 2027-01-02 (phone check blocks payment, manual payouts, 3 code tries); the rest are still *Assumed*. No VAT at launch (D-070).
- The live site runs `main` (https://part-one-murex.vercel.app). Version 1 went live on 2027-01-02 on an empty Supabase database; see `docs/local-development.md` → Production.

> Note (2026-12-26): since this was written, `marketplace-v1` was merged into `main`
> (926c065), and its Vercel build passed.

## Decisions that changed

| Topic | Now | Replaces |
|---|---|---|
| Discounts | Brand referral links with discounts are in version 1 | D-004 |
| Brand posts | Brand photo posts are in version 1; video is later | D-002, D-005 |
| Email | Email is used for sign-in codes only | D-006 |
| Delivery price | Included in the listed price | D-011 |
| Commission base | 10% of what the buyer pays, delivery included. Leading option, not final | D-012, D-022 |
| Releasing money | After the buyer confirms receipt, not when the seller marks it delivered | D-023 |
| Payouts | Manual at first. No automatic payouts | D-024, D-025 |
| Backend | Stay in the Next.js app. No separate NestJS service | D-040 |

Unchanged: only brands post (D-048), no vendor lock-in (D-001), one login per brand (D-030).

## Rules to build

### Sign-in
- Google, plus a 6-digit email code sent with Resend. No Apple, no magic link, no SMS.
- Store only a hash of the code. Expire it after 10 minutes, allow 3 tries (D-061), and limit requests per email and per IP.
- A correct code creates the same session as Google sign-in (`createSession`). The same verified email opens the same account.

### Brands
- Anyone can apply. An admin approves each brand by hand.
- The application includes the brand's location and the areas it delivers to.
- Brands can hide comments on their posts. They cannot hide reviews, only reply or report. *(Recommended, not confirmed)*
- Brands can report other brands for fakes. *(Recommended, not confirmed)*

### Feed and social
- Home shows brand photo posts. Each post links to a product.
- Users can like, comment, share, save and follow. They cannot post.
- Reviews are only for buyers whose order was delivered.

### Delivery
- Lagos only at launch.
- Brands deliver their own orders. Part One does not.
- Shoppers pick their area. If the brand doesn't deliver there, show it on the product page and block checkout. The checkout address is what counts.
- Keep clothing price and delivery cost as separate fields, even though the shopper sees one price.

### Phone number
- Ask for it at the first order, not at sign-up.
- Verification uses WhatsApp: the app shows a code and the user sends it to Part One's number. For version 1, an admin checks it by hand and marks it verified. No WhatsApp API yet.
- Buyers must be verified before they pay (D-057, changed 2027-01-02).
- A brand sees the buyer's name, phone and address only for its own orders, and only after payment is confirmed. Never show the buyer's email.

### Referral discounts
- A referral link belongs to a brand, not to a shopper.
- The brand sets the discount (maximum 10%), the eligible products and how many buyers can use it.
- Count completed purchases against that limit, not clicks.
- The discount applies only to that brand's items, and only if the brand opted in.
- Show the brand exactly what it keeps per sale before it turns an offer on.

### Money
All amounts are integer kobo. Rates and caps are settings, never fixed in code. Save the rate and amounts on each order.

```
buyer_pays   = listed_price - discount
commission   = 10% of buyer_pays
brand_gets   = buyer_pays - commission
```

Charging commission on the discounted price is how the platform "covers 10% of the discount". Don't add a second calculation for it.

Test case, in naira:

| Item | Amount |
|---|---|
| Clothing 20,000 + delivery 5,000, listed price | 25,000 |
| 10% discount | 2,500 |
| Buyer pays | 22,500 |
| Commission | 2,250 |
| Brand gets | 20,250 |
| Brand keeps after delivery | 15,250 |

### Payments
- Build against Paystack test mode, behind a payment interface so the method can change.
- **Do not take live payments yet.** The legal way to hold buyers' money is unresolved.
- Preferred: Paystack split payments with the brand's share held until release. Paystack has not confirmed this. Its public subaccount docs don't list manual settlement as a setting.
- An unregistered business can use a Paystack Starter account: ₦8 million total limit, no Transfers.
- Mark orders paid only from a verified webhook or an admin's manual confirmation, never from the browser redirect.

## Build order

1. **Database, sign-in, waitlist.** Postgres, Google keys, email codes, saved waitlist entries. *Done when a new user can sign in both ways and a waitlist entry is in the database.*
2. **Brands and products.** Application, approval, product upload, photo storage (S3-compatible). *Done when an approved brand's product appears in the shop.*
3. **Feed.** Photo posts, follow, like, comment. *Done when a post appears for a follower and links to its product.*
4. **Cart and orders.** Checkout, delivery areas, Paystack test mode, order status, buyer confirmation. *Done when a test order goes from cart to confirmed receipt.*
5. **Referral links, testing, launch checks.** *Done when the test case above passes in a real test order.*

If time runs out, cut referral links first.

## Before going public

- Turn demo login off: leave `ALLOW_DEMO_LOGIN` unset.
- Replace the real brand names in the mock data (D-052) unless each brand has agreed.
- Test that one brand cannot see another brand's orders or buyers.

## Still open

Ask Success before building anything that depends on these.

- Final commission rate and base
- How buyers' money is held, and whose name the account is in
- ~~VAT: the docs add it on top at checkout, but prices are now meant to be all-in~~ — answered 2026-12-26: VAT is added at checkout (D-054); changed 2027-01-02: **no VAT at launch**, rate 0% until switched on in settings (D-070)
- What happens if a buyer never confirms receipt
- Whether following your first 3 or 5 brands gives a discount, as well as referral links
- ~~Customer reposts: keep them, or replace them with brand posts?~~ — answered 2026-12-26: keep them, plus invite links (D-055)
- Refund rules when delivery is part of the price (D-018, D-019)
