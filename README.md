# Scaffolding Builders — TASKVORO scaffolding workspace

A web app for a scaffolding business that prices, supplies, erects, inspects, hires out and collects scaffold. It is a Next.js app hosted on Render (Clerk sign-in, Turso database, documents on a persistent disk) and is configured around the **TASKVORO Scaffolding Business Induction** pack (Victorian edition).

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

## Deploy on Render

The app runs as a Node web service on Render with **Clerk** (sign-in), **Turso** (SQLite database) and a Render **persistent disk** for uploaded documents. `render.yaml` describes the service; all variables are listed in `.env.example`.

1. **Clerk** — create an application at dashboard.clerk.com with email sign-in (add Google or Microsoft if wanted). Copy `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`. Access is decided by the user's *verified* primary email against `lib/team-policy.ts` and the in-app employee list.
2. **Turso** — create a database at app.turso.tech, note its URL (`TURSO_DATABASE_URL`) and create a token (`TURSO_AUTH_TOKEN`). Apply the schema once, either by pasting `drizzle/0000_wild_cardiac.sql` into the Turso SQL shell or from your machine:
   ```sh
   TURSO_DATABASE_URL=... TURSO_AUTH_TOKEN=... pnpm db:migrate
   ```
3. **Render** — New → **Blueprint** → choose this repo. Render reads `render.yaml`, asks for the Clerk, Turso and (optional) OpenAI values, and creates a Starter web service with a 1 GB disk at `/var/data`. Disks need a paid instance.
4. The business owner (first email in `lib/team-policy.ts`) signs in first to initialise the shared workspace.

Uploaded files are saved on the disk under `STORAGE_DIR` and only served through the signed-in API. Render snapshots disks daily; a service with a disk runs as a single instance and has a few seconds of downtime on each deploy.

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
