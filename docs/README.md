# Part One — Documentation

This folder is the build guide for Part One. It grows with the frontend: every
screen built against mock data records here what the backend and database must
provide to make it real.

> **Status (2026-12-26):** Frontend on mock data, merged to `main`. Google sign-in with
> Postgres sessions is built (D-053) and waits for a database and Google OAuth client.
> Community feed ranked by popularity (D-051); trending and recommendations are planned
> in [`recommendations.md`](recommendations.md). The rest of the backend stack (D-040) is
> still a *proposal awaiting owner approval*.

## Read in this order

| Doc | What it covers |
|---|---|
| [project-status.md](project-status.md) | **Where things stand (2027-01-02):** timeline, what's built, data flow, algorithms, open decisions, your next actions. |
| [version-1-updates.md](version-1-updates.md) | Decisions and build order agreed 2026-12-26. **Wins over decisions.md where they differ.** |
| [legal-requirements.md](legal-requirements.md) | Founders' agreement, CAC, Paystack limits, holding buyers' money, refunds, data protection, tax. Research notes, not legal advice. |
| [local-development.md](local-development.md) | Run the app, database, fake payments and the 10 end-to-end tests on your computer. |
| [decisions.md](decisions.md) | Every product/technical decision: approved, assumed, or open. **Start here.** |
| [frontend/structure.md](frontend/structure.md) | How the frontend is organised and how mock data gets swapped for the API |
| [backend/architecture.md](backend/architecture.md) | Proposed backend stack and module layout (pending approval) |
| [backend/database.md](backend/database.md) | Draft schema: tables, keys, constraints, indexes, money rules |
| [backend/api-contract.md](backend/api-contract.md) | Every endpoint the frontend calls, mapped to the function that calls it |
| [backend/auth-and-rbac.md](backend/auth-and-rbac.md) | Google sign-in, sessions, roles, permissions, data scoping, audit log |
| [backend/orders-and-payments.md](backend/orders-and-payments.md) | Checkout, Paystack, webhooks, stock, order states, refunds, ledger, payouts |
| [backend/operations.md](backend/operations.md) | Jobs, environments, secrets, monitoring, security checklist, testing |
| [recommendations.md](recommendations.md) | Structure for the future recommendation engine and v2 (TikTok-style) content |

## Repository layout

```
Part One/  (GitHub: s01-alt/part-one)
├── docs/          ← you are here (design/homepage-inspo.png = brand reference)
├── src/           ← Next.js frontend (mock data until the API exists)
├── public/
└── package.json …  app config at the repo root (Vercel deploys from here)
```

## Conventions

- **Money** is always integer **kobo** (₦1 = 100 kobo), in the database, the API and the frontend.
- **Times** are UTC ISO-8601 in storage and APIs; display in `Africa/Lagos`.
- **IDs** are opaque strings with a type prefix (`prd_…`, `ord_…`) — see database.md.
- "Mock" in code comments marks something that only works because there is no backend yet.
