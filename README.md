# LendLoop

A neighborhood tool-lending board. Neighbors list tools, request to borrow them for a date range, approve or decline requests and mark loans returned. Emails and overdue reminders are sent by n8n, which talks to Convex over HMAC-signed HTTP.

**Stack:** Next.js 16 (App Router) · Clerk · Convex · n8n (Docker) · Mailpit · TypeScript · Tailwind CSS 4 · Vitest + convex-test

## Features

| Area | What it does |
| --- | --- |
| Public page (`/`) | Name, tagline, read-only tool list (name and category only), "Sign in to lend or borrow" |
| All Tools | Every listing with availability, filter by category, search, request to borrow for a date range |
| My Listings | Create, edit and remove your own tools |
| My Requests | Your borrow requests with status, overdue badge and automation activity |
| Incoming Requests | Requests for your tools: approve, decline, mark returned |
| Notifications | Bell dropdown with live unread count (new request, approved, declined, returned, overdue) |
| Admin Panel | All loans, n8n automation activity feed, remove any listing, toggle Trusted Lender |
| n8n | Request/status email notifications, daily overdue reminders with write-back, error-alert workflow |

## Architecture

```mermaid
flowchart LR
    B["Browser<br/>Next.js"]
    K["Clerk"]
    C["Convex"]
    N["n8n"]
    M["Mailpit"]
    B -- "1" --> K
    B -- "2" --> C
    C -- "3" --> K
    C -- "4" --> N
    N -- "5" --> C
    N -- "6" --> M
```

| # | From → To | What happens |
| --- | --- | --- |
| 1 | Browser → Clerk | Sign in; Clerk issues a session JWT with `role`, `name`, `email` claims |
| 2 | Browser → Convex | Live queries and mutations, JWT attached to every call |
| 3 | Convex → Clerk | Convex verifies the JWT against Clerk's JWKS |
| 4 | Convex → n8n | `POST /webhook/lendloop-loan-events`, HMAC-signed, retried with back-off |
| 5 | n8n → Convex | `GET /api/n8n/overdue-loans` and `POST /api/n8n/reminder-status`, HMAC-signed |
| 6 | n8n → Mailpit | Emails over SMTP (dev inbox) |

- **Next.js** renders the UI. Dashboard routes are protected with `auth.protect()` in `src/app/dashboard/layout.tsx`; every view subscribes to Convex queries, so changes appear live.
- **Clerk** issues the session token. Its custom claims (`role`, `name`, `email`) are the only source of a user's role.
- **Convex** owns all data and **all authorization**. Every public function calls `requireUser`/`requireAdmin` (`convex/lib/auth.ts`) and checks ownership itself; the UI hiding a button is never the control.
- **n8n** only sees what it needs to send an email, and reports back through two signed HTTP endpoints.

### Data model (`convex/schema.ts`)

| Table | Purpose |
| --- | --- |
| `users` | Mirror of the Clerk user (name, email, role, `isTrustedLender`, denormalized `toolCount`) |
| `tools` | Listings: name, category, condition, description, `isAvailable` |
| `loans` | Borrow requests: tool, lender, borrower, `startDate`/`endDate` (`YYYY-MM-DD`), status `pending → approved/declined → returned` |
| `automationLogs` | One row per n8n delivery, unique by `idempotencyKey`, shown on loan cards and the admin feed |
| `notifications` | In-app notifications for the bell dropdown |

### Event flow

1. A loan mutation (`requestBorrow`, `approveLoan`, `declineLoan`, `markReturned`, or a listing removal that declines pending requests) calls `emitLoanEvent` (`convex/notifications.ts`). In the same transaction it writes the in-app notification and schedules `notifications.deliver`.
2. `deliver` builds a minimal payload, signs it and POSTs it to n8n. A non-2xx response or a network error is retried after 10 s, 60 s and 300 s (4 attempts). The outcome is written to `automationLogs` under `notify:<event>:<loanId>`.
3. n8n workflow **01** verifies the signature, picks the template for the event, emails the recipient (the lender for a new request, the borrower otherwise) and replies `200`. If the signature is invalid it replies `401`; if sending fails it replies `500` so Convex retries.
4. n8n workflow **02** runs daily at 09:00 UTC. It fetches overdue loans from Convex, emails each borrower and POSTs `sent` or `failed` back to Convex under `overdue:<loanId>:<YYYY-MM-DD>`. Convex then adds an "overdue" notification for the borrower.
5. n8n workflow **03** is the error workflow for 01 and 02. It emails `LENDLOOP_ALERT_EMAIL` with the workflow, execution id, failed node and error message.

## Local setup

**Prerequisites:** Node.js 20+, Docker Desktop, a free Clerk account.

### 1. Install

```bash
git clone https://github.com/AKasem1/lendloop.git
cd lendloop
npm install
```

### 2. Clerk

1. Create a Clerk application with email sign-in.
2. In **Integrations → Convex**, activate the integration. This makes Clerk session tokens carry `aud: "convex"`, which `convex/auth.config.ts` expects. Note the **Frontend API URL**; it is your `CLERK_JWT_ISSUER_DOMAIN`.
3. In **Sessions → Customize session token**, add these claims:

   ```json
   {
     "role": "{{user.public_metadata.role}}",
     "name": "{{user.full_name}}",
     "email": "{{user.primary_email_address}}"
   }
   ```

4. Copy the publishable and secret keys into `.env.local` (see step 3).
5. To make yourself an admin, sign up once, then set the user's **public metadata** to `{"role": "admin"}` in the Clerk dashboard and sign out and back in. Users without the claim are regular users.

### 3. Convex

```bash
npx convex dev
```

The first run asks you to log in or choose a local deployment, then writes `CONVEX_DEPLOYMENT` and `NEXT_PUBLIC_CONVEX_URL` to `.env.local`. Keep it running: it deploys functions as you edit them.

Add the Clerk keys to `.env.local`:

```bash
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
```

Generate two secrets, one per direction, and set the Convex environment variables:

```bash
openssl rand -hex 32   # LENDLOOP_WEBHOOK_SECRET   (Convex -> n8n)
openssl rand -hex 32   # LENDLOOP_N8N_API_SECRET   (n8n -> Convex)

npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<your-app>.clerk.accounts.dev
npx convex env set N8N_WEBHOOK_URL http://localhost:5678/webhook/lendloop-loan-events
npx convex env set LENDLOOP_WEBHOOK_SECRET <first secret>
npx convex env set LENDLOOP_N8N_API_SECRET <second secret>
```

`N8N_WEBHOOK_URL` above is for a **local** Convex backend, which runs on your machine and can reach `localhost:5678`. A **Convex Cloud** deployment cannot reach your laptop: expose n8n with a tunnel (`cloudflared tunnel --url http://localhost:5678` or `ngrok http 5678`), use `https://<tunnel>/webhook/lendloop-loan-events` here and set `N8N_WEBHOOK_BASE_URL` to the tunnel URL in step 4.

### 4. n8n and Mailpit (Docker)

Copy `.env.example`'s Docker section into `.env` and fill it in:

```bash
N8N_ENCRYPTION_KEY=<openssl rand -hex 32>
LENDLOOP_WEBHOOK_SECRET=<same first secret>
LENDLOOP_N8N_API_SECRET=<same second secret>
# Convex HTTP actions URL as seen from inside the container
LENDLOOP_CONVEX_SITE_URL=http://host.docker.internal:3211   # local backend; Cloud: https://<deployment>.convex.site
LENDLOOP_APP_URL=http://localhost:3000
LENDLOOP_ALERT_EMAIL=ops@lendloop.local
GENERIC_TIMEZONE=UTC
N8N_WEBHOOK_BASE_URL=http://localhost:5678/
```

Then start the containers and import the workflows:

```bash
docker compose up -d
./n8n/setup.sh
```

`n8n/setup.sh` creates the Mailpit SMTP credential inside n8n, imports `n8n/workflows/*.json` and publishes all three workflows. Running it again replaces them cleanly.

| Service | URL |
| --- | --- |
| n8n editor | http://localhost:5678 (create a local owner account on first visit) |
| Mailpit inbox | http://localhost:8025 (every email sent by n8n lands here; nothing reaches real inboxes) |

### 5. Run the app

```bash
npm run dev
```

Open http://localhost:3000 with `npx convex dev` still running.

### 6. Demo data (optional)

These are internal Convex functions, callable only from the CLI or dashboard:

```bash
npx convex run seed:demo            # "Demo Neighbor" (trusted lender) with 6 tools
npx convex run seed:demoRequests    # Demo Neighbor requests every other available tool
npx convex run seed:backdateLoan    # makes the newest approved loan 3 days overdue
```

Upgrading a deployment that has tools from before the `toolCount` field? Run `npx convex run users:backfillToolCounts` once (it is safe to repeat).

To see an overdue reminder end to end: approve a request, run `seed:backdateLoan`, then open **LendLoop · 02 Overdue reminders** in n8n and click **Execute workflow**. Check Mailpit and the loan card ("Overdue reminder sent").

## Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOYMENT` | `.env.local` (written by `npx convex dev`) | Convex client connection |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | `.env.local` | Clerk |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex env | Issuer Convex trusts for JWTs |
| `N8N_WEBHOOK_URL` | Convex env | Where Convex POSTs loan events |
| `LENDLOOP_WEBHOOK_SECRET` | Convex env and Docker `.env` | Signs Convex → n8n |
| `LENDLOOP_N8N_API_SECRET` | Convex env and Docker `.env` | Signs n8n → Convex |
| `N8N_ENCRYPTION_KEY` | Docker `.env` | Encrypts n8n's stored credentials |
| `LENDLOOP_CONVEX_SITE_URL` | Docker `.env` | Convex HTTP actions base URL for n8n |
| `LENDLOOP_APP_URL` | Docker `.env` | Links inside emails |
| `LENDLOOP_ALERT_EMAIL` | Docker `.env` | Recipient of workflow-failure alerts |
| `N8N_WEBHOOK_BASE_URL`, `GENERIC_TIMEZONE` | Docker `.env` | n8n public URL and schedule timezone |

`.env*` files are gitignored except `.env.example`.

## n8n workflows

Exported to `n8n/workflows/`:

| File | Trigger | Steps |
| --- | --- | --- |
| `01-request-notification.json` | Webhook `POST /webhook/lendloop-loan-events` | Verify HMAC → compose email per event → send (3 tries) → respond `200`; invalid signature → `401` |
| `02-overdue-reminders.json` | Daily 09:00 UTC, or manual | Sign GET → fetch overdue loans (3 tries) → one item per loan → send reminder → sign and POST `sent`; on email failure POST `failed` and stop with an error |
| `03-error-handler.json` | Error Trigger | Format alert (metadata only) → email `LENDLOOP_ALERT_EMAIL` |

The workflow JSON contains **no secrets**. Code nodes read secrets from `$env` at run time, and the SMTP node refers to its credential by id only; the credential itself is created by `setup.sh` and stored encrypted with `N8N_ENCRYPTION_KEY`.

## Security and data-minimization decisions

**Authorization lives in Convex.**
- Every query and mutation authenticates from the verified Clerk JWT. The role is read from the token's `role` claim on every call (`roleFromIdentity`); the `users.role` column is only a display mirror, so a stale or tampered row cannot grant admin.
- Users can act only on their own data: only the owner edits a tool; only the lender approves or declines; only the lender (or an admin) marks a loan returned; you cannot borrow your own tool; users read and mark only their own notifications.
- Admin-only functions (`listAllAdmin`, `listLendersAdmin`, `toggleTrustedLender`, `automation.recentAdmin`, removing someone else's listing) call `requireAdmin`.
- Seed and n8n-facing functions are `internal*`, so browsers cannot call them.
- Errors are `ConvexError({ code, message })`, so the UI shows a clear message without leaking internals.

**Public data is projected server-side.** `tools.listPublic` has a `returns` validator that allows only `_id`, `name` and `category`. Owners, conditions, descriptions and availability never reach anonymous visitors, even through the raw API.

**HMAC in both directions, separate secrets.**
- Signature: `HMAC-SHA256(secret, "<unix-ts>.<METHOD>.<path>.<raw body>")`, sent as `x-lendloop-timestamp` and `x-lendloop-signature: sha256=<hex>`.
- Binding the method and path stops a signature for one endpoint being replayed against another. A ±5-minute timestamp window limits replay.
- Comparison is constant-time: `crypto.subtle.verify` in Convex, `crypto.timingSafeEqual` in n8n.
- Convex → n8n and n8n → Convex use different secrets, so a leak on one side cannot forge calls in the other direction.
- Convex's endpoints return `503` if their secret is unset, `413` for bodies over 10 KB, `401` (with the reason logged server-side only) for a bad signature, and `400` for a malformed body.

**Idempotent write-backs.**
- Every delivery is keyed: `notify:<event>:<loanId>` and `overdue:<loanId>:<YYYY-MM-DD>`. A repeated write is ignored; a later `sent` may upgrade an earlier `failed`.
- The overdue endpoint excludes loans already reminded today, so re-running workflow 02 sends nothing twice.
- `reminder-status` rejects keys that don't match the loan id, so one loan's key can't mark another loan.

**Minimal payloads.**
- Convex sends n8n only: event, event id, timestamp, recipient name and email, the other party's name, tool name and the two dates. No user ids, Clerk ids, roles, tool descriptions or other loans.
- The overdue endpoint returns only what a reminder needs: loan id, key, borrower name and email, tool name, end date and days overdue.
- Error alerts contain run metadata only, never payload data.
- The public page receives only tool name and category.

**Retries plus error workflow.**
- Convex retries delivery 4 times with back-off. n8n retries the email and HTTP nodes 3 times.
- Failures that remain become a red `failed` entry on the loan card and in the admin feed, and trigger the error workflow's alert email.

## Production notes

What I would change before real users:

- **n8n:** managed n8n or self-hosted with Postgres (not SQLite), queue mode with workers, `N8N_ENCRYPTION_KEY` in a secrets manager, SSO for the editor. Set `EXECUTIONS_DATA_SAVE_ON_SUCCESS=none` (or short pruning) so execution history doesn't accumulate personal data; the dev settings save every execution for debugging.
- **Network:** TLS everywhere. Only the one webhook path exposed publicly, behind a reverse proxy with rate limits; the n8n editor private (VPN or IP allowlist). Optionally allowlist Convex's egress for the webhook.
- **Email:** replace Mailpit with a transactional provider (Postmark, SES, Resend) on a verified domain with SPF, DKIM and DMARC; handle bounces and unsubscribes.
- **Secrets:** support two active keys per direction (sign with new, verify with either) so secrets rotate without downtime; rotate on a schedule and on staff changes.
- **Reliability:** a dead-letter view for `failed` automation logs with a "retry" action; alerts to Slack/PagerDuty in addition to email; Sentry in Next.js and Convex; uptime checks on the webhook.
- **Data:** a retention policy for loans, logs and notifications; account deletion that removes or anonymizes the Clerk user, the `users` row and their notifications; audit log of admin actions (listing removals, Trusted Lender changes).
- **Abuse:** rate limits on `requestBorrow` and listing creation; content moderation for tool descriptions.
- **Auth:** keep roles in Clerk metadata managed by an admin-only flow, not the Clerk dashboard by hand; set short session-token lifetimes.
- **CI:** run `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` on every PR; deploy Convex with `npx convex deploy` from CI.

## Testing

```bash
npm test            # 54 Convex tests (convex-test + Vitest, edge runtime)
npm run typecheck
npm run lint
npm run build
```

The tests cover:
- RBAC: regular users are blocked from admin functions and from other users' tools, loans and notifications.
- The public projection.
- Loan rules: date validation, overlap, duplicates, self-borrowing.
- HMAC signing and verification, including tampering, stale timestamps and wrong paths.
- Signed HTTP endpoints.
- Notification payload contents, retries and idempotency.
- Overdue write-backs and in-app notifications.

## Project layout

```
convex/            schema, queries/mutations, HTTP routes, HMAC, seeds, tests
  lib/             auth (RBAC), HMAC, date rules, validators
n8n/workflows/     exported n8n workflow JSON (no secrets)
n8n/setup.sh       imports credential + workflows and publishes them
src/app/           public page, sign-in, dashboard routes
src/components/    UI components (tool cards, dialogs, notification bell, …)
docker-compose.yml n8n + Mailpit
```
