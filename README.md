# Scaffolding Builders — TASKVORO scaffolding workspace

A web app for a scaffolding business that prices, supplies, erects, inspects, hires out and collects scaffold. It is a Next.js app hosted on Vercel (Clerk sign-in, Turso database, Vercel Blob storage) and is configured around the **TASKVORO Scaffolding Business Induction** pack (Victorian edition).

## What the app covers

| Induction stage | Where |
| --- | --- |
| 01–02 Enquiry, site measure | **Jobs** — job, client / builder, site, scope; upload survey photos, drawings and design documents with revisions |
| 03 Design & scope | **Operations → Areas & design** — one record per scaffold area: system, configuration, loading, design reference, revision, designer, release |
| 04 Quote & agreement | **Job → Component list / Quote** — components by catalogue category, area and stock owner; quote from survey/design, labour, hire weeks (included and minimum), transport, inspections, hired-in and extras. **Areas & design** records the accepted quote, client PO and hire terms per area |
| 05 Stock & crew allocation | Yard pick list CSV; **Hire-in request** email + CSV for hired-in components |
| 06 Dispatch | **Team → Dispatch & return dockets** (yard and site staff) |
| 07 Erection & progress | **Job progress**, **SWMS**, **Site sign-in**, clock in / out |
| 08–09 Handover, inspections | **Inspections & tags** — handover, scheduled and event-triggered inspections; next-due tracking; printable scaffold tags |
| 10 Alteration / extension | **Variations** — written client agreement and design review before work; holds erection, handover and close-out |
| 11–12 Off-hire, dismantle, collection | **Hire & off-hire** — handover, off-hire request, agreed charge stop, dismantle, collection and yard receipt recorded separately per area; charge periods per area (partial off-hire) |
| 13–14 Return, reconcile, quarantine | **Stock & returns** — out vs returned sound vs quarantined vs missing, by component and inventory owner; stock cases with charge / credit history |
| 15–16 Final invoice, close & review | **Close-out** — blocked until areas are charge-stopped and received, stock is balanced and variations are cleared |
| Reference | **Setup checklist** — the 16 workflow stages, return checklist and pilot tests |

Management users see everything. Employees (enabled under Team → Employee access) can clock in / out, see their own hours and record dockets.

## Configure before use

1. `lib/team-policy.ts` — replace `owner@example.com` with the business owner's sign-in email (first entry = owner) and add other managers.
2. `lib/business.ts` — business details, default rates, hired-in supplier and the reports recipient from the returned induction workbook. Unknown rates stay `null` and are asked for on each quote rather than guessed.
3. Optional: set `OPENAI_API_KEY` (and `OPENAI_MODEL`) to enable drafting component lists from PDFs. Without it, everything else works manually.

## Deploy on Vercel

The app runs on Vercel with **Clerk** (sign-in), **Turso** (SQLite database) and **Vercel Blob** (private document storage). All variables are listed in `.env.example`.

1. **Clerk** — create an application at dashboard.clerk.com with email sign-in (add Google or Microsoft if wanted). Copy `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`. Access is decided by the user's *verified* primary email against `lib/team-policy.ts` and the in-app employee list.
2. **Turso** — create a database (Vercel Marketplace → Turso, or `turso db create scaffolding`), note `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`, then apply the schema once from your machine:
   ```sh
   TURSO_DATABASE_URL=... TURSO_AUTH_TOKEN=... pnpm db:migrate
   ```
3. **Vercel project** — import the GitHub repo (framework is detected from `vercel.json`). Under Storage, create a **Blob** store and connect it to the project (this sets `BLOB_READ_WRITE_TOKEN`). Add the Clerk and Turso variables, then deploy.
4. The business owner (first email in `lib/team-policy.ts`) signs in first to initialise the shared workspace.

Uploads go straight from the browser to Blob storage (up to 25 MB) and are then checked and recorded by the API, so they are not limited by Vercel's 4.5 MB request size. Files are stored privately and only served through the signed-in API.

## Develop and check

Requires Node ≥ 22.13 and pnpm 11.25.

```sh
cp .env.example .env.local   # fill in the values
pnpm install --frozen-lockfile
pnpm dev
pnpm exec tsc --noEmit
pnpm test            # workforce access, variations and the induction pilot scenarios
pnpm db:generate     # after changing db/schema.ts
pnpm db:migrate      # apply drizzle/ migrations to TURSO_DATABASE_URL
```

`tests/scaffold-check.mjs` exercises the induction pack's pilot tests: partial off-hire across front and rear areas, minimum / included hire, the 100 / 94 / 4 / 2 return reconciliation with a charge and later credit on one case, quote totals with GST, and the workflow gates.

## Limits

- Email is not connected: hire-in requests download as `.eml`/CSV drafts, and reports are queued in the app.
- No direct Xero integration; record the final invoice / Xero reference at close-out.
- Safety content (SWMS template, inspection checklist, sign-in checks) is a Victorian starting point. The responsible safety lead must review it against the business's own SWMS and current WorkSafe guidance. App records do not replace scaffold design, engineering certification or a competent person's inspection.
