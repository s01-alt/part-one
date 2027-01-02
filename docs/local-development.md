# Local development

How to run Part One on your own computer, with a local database, fake payments and test emails.

## 1. Start a database

Any PostgreSQL 15+ works. On this Windows machine a separate cluster runs on **port 5433** (so it doesn't touch the PostgreSQL service on 5432):

```bash
# once: create the cluster (trust auth, local only)
"C:/Program Files/PostgreSQL/18/bin/initdb" -D "$LOCALAPPDATA/part-one/pgdata" -U postgres --auth=trust -E UTF8 --locale=C
# every time you restart the computer:
"C:/Program Files/PostgreSQL/18/bin/pg_ctl" -D "$LOCALAPPDATA/part-one/pgdata" -o "-p 5433" -l "$LOCALAPPDATA/part-one/pg.log" start
# once: create the databases
"C:/Program Files/PostgreSQL/18/bin/psql" -h localhost -p 5433 -U postgres -c "create database partone" -c "create database partone_test"
```

Stop it with the same `pg_ctl` command and `stop` instead of `start`.

## 2. Configure `.env`

Copy `.env.example` to `.env` and set at least:

```
DATABASE_URL="postgresql://postgres@localhost:5433/partone"
DIRECT_URL="postgresql://postgres@localhost:5433/partone"
APP_URL="http://localhost:3000"
AUTH_SECRET="any-long-random-string"
ALLOW_DEMO_LOGIN="1"
PAYMENT_PROVIDER="fake"
FAKE_PAYSTACK_SECRET="any-string"
STORAGE_DRIVER="local"
FOUNDER_EMAILS="you@example.com"
```

Never commit `.env`.

## 3. Create the tables and demo data

```bash
npx prisma migrate deploy   # creates the tables
npm run db:seed             # 8 brands, 28 products, demo users and orders
SEED_RESET=1 npm run db:seed   # wipe and re-seed (local databases only)
```

## 4. Run the app

```bash
npm run dev
```

- **Sign in**: on `/login`, use a demo account, or type any email. Without `RESEND_API_KEY` the code is written to `.dev-mail/outbox.jsonl` (and printed in the terminal).
- **Pay**: checkout sends you to `/dev/pay/<reference>`, a stand-in for Paystack. "Pay (test)" sends a signed webhook to `/api/webhooks/fake`, exactly like Paystack would.
- **Photos** are saved in `.uploads/` and served from `/uploads/...`.

### Paystack test mode

Set `PAYMENT_PROVIDER="paystack"` and `PAYSTACK_SECRET_KEY="sk_test_..."`. In the Paystack dashboard set the webhook URL to `{APP_URL}/api/webhooks/paystack` (use a tunnel such as `ngrok` locally). Live keys (`sk_live_`) are refused unless `ALLOW_LIVE_PAYMENTS=1`. Don't set that until the legal items in `docs/legal-requirements.md` are done.

## 5. Tests

```bash
npm test          # money maths unit tests
npm run lint
npx tsc --noEmit
npm run test:e2e  # 10 end-to-end journeys (about 3 minutes)
```

The end-to-end tests (`e2e/`) wipe and re-seed the **`partone_test`** database, build the app, start it on port 3100 with fake payments and the dev email outbox, then drive Chromium through the real app. `E2E_SKIP_BUILD=1 npm run test:e2e` reuses the last build if only the tests changed. The first time, install the browser with `npx playwright install chromium`.

| # | Journey |
|---|---|
| 1 | Waitlist sign-up is saved, once per email |
| 2 | Email-code sign-in creates one account; sessions and codes are stored hashed |
| 3 | 5 wrong codes lock the code; a 4th code request in 15 minutes is refused |
| 4 | Brand application → founder approves → brand dashboard |
| 5 | Brand uploads a product with a photo; it shows in the shop at clothing + delivery |
| 6 | Brand photo post reaches a follower, links to the product; like, comment; brand hides the comment |
| 7 | Product page warns about delivery area; checkout blocks it |
| 8 | Order → fake Paystack → webhook → brand sees name/phone/address (never email) → ships → buyer confirms → money available → review |
| 9 | Referral link 10% on ₦25,000 (VAT 0): buyer pays ₦22,500, commission ₦2,250, brand gets ₦20,250; purchases count, clicks don't |
| 10 | Another brand or buyer can't see an order; forged or underpaid webhooks and the redirect alone don't mark paid; unpaid orders are hidden from brands |

## Check outside services

After adding keys to `.env`, run:

```bash
npm run check:services
```

It checks the database, Google, Resend, Paystack (test key only), the photo bucket (uploads one tiny test image) and the WhatsApp number. It prints pass/fail, never the keys. Nothing is charged and no email is sent.

## Production checklist (short)

- A hosted Postgres (Supabase). Run `npx prisma migrate deploy` against it. The migration turns on row-level security with no policies, so only the server's database user can read tables.
- `AUTH_SECRET`, `RESEND_API_KEY` + `EMAIL_FROM` (verified domain), Google keys, `STORAGE_DRIVER="s3"` + `S3_*`.
- Leave `ALLOW_DEMO_LOGIN`, `ALLOW_FAKE_PAYMENTS`, `ALLOW_DEV_OUTBOX` and `ALLOW_LIVE_PAYMENTS` unset.

## Production

- **Site:** Vercel project `part-one`, production branch `main`, https://part-one-murex.vercel.app. Functions run in London (`lhr1`, `vercel.json`) next to the database.
- **Database:** Supabase project `part-one` (eu-west-2, London). The app signs in as its own role, `partone_app`, which owns the tables; `postgres` is not used by the app. Pooler host `aws-1-eu-west-2.pooler.supabase.com` (6543 for the app, 5432 for migrations). Every table has RLS on with no policies, so Supabase's REST API can't read them.
- **Settings on Vercel (Production):** `DATABASE_URL`, `DIRECT_URL`, `DATABASE_CA_CERT`, `AUTH_SECRET`, `APP_URL`, `PAYMENT_PROVIDER`. A copy lives in the git-ignored `.env.vercel-production` on the founder's computer. `ALLOW_DEMO_LOGIN`, `ALLOW_FAKE_PAYMENTS`, `ALLOW_DEV_OUTBOX` and `ALLOW_LIVE_PAYMENTS` stay unset.
- **Preview deployments** (other branches) have no database settings, so their builds fail. That does not affect production.
- **New migrations:** run `npx prisma migrate deploy` with `DIRECT_URL` from `.env.vercel-production`.

