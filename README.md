# ORVEX Admissions OS — Phase 2 in progress

Local staff sign-in, session validation and a fictional Northstar overview are executable. See [plan](PLAN.md), [architecture decision](spec/ADR-0001.md) and [traceability](spec/TRACEABILITY.md).

## Local institute setup and invitation

Use a new Compose project for migration 0014 and the new Keycloak fixture. For example, set `$env:COMPOSE_PROJECT_NAME = "orvex-setup-demo"` in the PowerShell terminal used for Compose before starting and stopping it. Stop older projects using the same ports first. This leaves their volumes intact. Set a separate ORVEX_INVITEE_PASSWORD before first startup.

1. Visit the [public preview](http://127.0.0.1:3000/) and select Staff sign-in. As owner, open Institute setup. Add a fictional branch with daily opening and closing times in IST, or edit an existing schedule.
2. Select a branch for Demo counsellor C and create an invitation. No email is sent. Copy the code before hiding it or reloading. Pending or expired invitations can be revoked and replaced.
3. In a separate private browser session, open [sign-in](http://127.0.0.1:3000/sign-in), expand Accept an invitation, enter the code, then authenticate as invitee using ORVEX_INVITEE_PASSWORD. The code is valid once for 24 hours. Refresh setup as owner to see Accepted. Revoking an unaccepted invitation is not removal of an active team member.

## Local API contracts

The generated [TypeScript declarations](spec/client.d.ts) expose paths, operations and response types. After updating the OpenAPI document, run `pnpm.cmd client:generate` then `pnpm.cmd client:check`. The overview uses the generated session type. CI checks schema and type drift separately. These types are not a runtime HTTP client.

The [OpenAPI 3.1 contract](spec/openapi.json) documents 34 implemented operations on 29 paths. The staff application and public pilot form use port 3000. The separate widget uses port 3100 with an in-memory visitor token, not a staff session. Run `pnpm.cmd --silent openapi` to print the document generated from [source schemas](packages/runtime/src/openapi.ts). The unit suite checks the committed copy, operation IDs and access declarations. The Edge suite validates representative JSON responses against [wire schemas](packages/runtime/src/responses.ts). Business checks such as membership and course expiry still run on the server.

## Staff controls and public preview

Institute setup lists counsellors and open assignments. Revocation removes workspace access on the next server check, not the global identity. Reassign open leads manually. No reinstatement UI yet. Only unused branches can be archived; keep at least one active branch. Archive retains data. In Tasks, Snooze moves the same task to a later IST time and records a reason without repeating a prior escalation.

The [pilot form](http://127.0.0.1:3000/contact) stores fictional requests separately from tenant records. Use an @example.invalid email. No email or booking is triggered. Keep ORVEX_CONTACT_KEY stable. Pricing is not a quotation and privacy/terms pages are unreviewed previews.

## Local web inbox

Use fresh volumes for migration 0014. Publish a valid Northstar course, then use two separate browser sessions:

1. Visitor: submit a fictional adult enquiry on [the web form](http://127.0.0.1:3000/enquire). Keep that tab open. Refreshing the entire page starts a different visit.
2. Staff: sign in as owner or the assigned counsellor, open [Inbox](http://127.0.0.1:3000/app/northstar/inbox) and choose Take over. Use the staff-only composer for a private note. Use the separate reply composer for a fictional service reply. Do not include personal or sensitive data.
3. Visitor: use Check replies or wait for the 10-second poll. Staff receive SSE invalidations and also refresh every 15 seconds. Withdrawing permission blocks future replies and further retrieval. Internal records remain. The widget session expires ten minutes after creation; restarting the server invalidates it.
4. Staff: Release to manual queue. Another staff member cannot post on a held thread. Owners may release stranded control. The latest 50 conversations are shown. Posting means stored locally, not delivered or read.

After a staff review request, use Message for staff to send a fictional course question. STOP withdraws web permission for this visit. Staff can mark a thread read, take over, save a private reply draft, reload it and post. Drafts are visible only to their author; notes are shared with authorized staff. No external channel or autonomous response is enabled.

## Local privacy review

After submitting an adult demo enquiry, choose a request type in the same widget session. Even after withdrawing that session's web permission, the visitor can request staff review until the session expires. As owner, open Privacy requests, then Start review. The queue shows up to 50 items, unreviewed first. No identity verification, export, rectification or deletion is performed automatically.

Use Review linked enquiry to inspect the masked record. If the contact explicitly asked to stop outreach, use Record contact opt-out and confirm the scope. The stop applies to that contact across courses and branches in the institute. It is not a per-session withdrawal. It cannot be undone by a new enquiry or by staff in this demo. Keep all tasks internal. Use fictional contacts only.

## Owner queue and metrics

The overview counts local enquiries (one per lead, not per message or unique person), current qualified leads, open follow-ups, overdue follow-ups and the escalated subset. Each count opens the matching pipeline filter. Reload for a fresh snapshot. Internal escalation flags an overdue task once while the worker runs; closing or replacing the task removes it from current counts. There is no external notification.

Lead filters run before pagination. Load older enquiries to extend the list; free-text search applies to loaded rows only. If a manual submission matches an active contact, branch and course, compare the existing masked record and follow-up. Confirm only after verifying the match. Recording a repeat appends history without replacing the assignee or due time. This does not merge separate identities.

## Local web intake and counsellor tasks

Use fresh database and Keycloak volumes (choose a new Compose project name to preserve old data). The new seed assigns stable demo branch IDs and adds a separate Vertex tenant. Older volumes do not have these mappings. Set ORVEX_COUNSELLOR_PASSWORD independently from the owner password. Keep loopback ports 3000, 3100 and 3200 free. After publishing a valid course for Nashik Central, open [Northstar enquiry](http://127.0.0.1:3000/enquire) without signing in. [Vertex](http://127.0.0.1:3200/) is a second host with an intentionally empty Pune catalogue. Neither site should show another branch's courses.

The isolated form on port 3100 accepts fictional @example.invalid addresses. Use the host pages, not the widget root. The [embed loader](apps/widget/embed.js) creates a frame with an origin-only referrer. Each approved frame receives a signed, single-use ticket, valid for 60 seconds. The frame exchanges it for an in-memory ten-minute session. Reload the host page after expiry or server restart. Strict referrer blocking prevents launch. No additional environment secret is needed. Confirm adult eligibility and web-only permission. Withdrawal ends session permission, not the internal task or stored record. No outbound service is enabled.

Open [sign-in](http://127.0.0.1:3000/sign-in) as counsellor with ORVEX_COUNSELLOR_PASSWORD to see My tasks. New web leads route to the first active branch counsellor by label (A in the seed) with an internal review due in about an hour. Duplicate active interests keep their existing assignment. The owner sees an organization-wide task queue; counsellors only see their own active branch assignments. The queue starts with the earliest 50 open items. Use Load more tasks for later items. Completing or snoozing refreshes the queue from the earliest deadline.

## Manual enquiry demo

On a fresh demo, publish a course, then choose Leads. Use only fictional confirmed adults (e.g. learner@example.invalid). Enter one email or phone, select a branch counsellor, and set a future IST task. Manual capture grants no messaging permission. The owner can reassign, record a confirmed outcome, complete and replace a follow-up, and inspect the timeline. Closing cancels the outstanding task. Fictional counsellor A has a local login; B is an assignment fixture and C can join by invitation.

Use a dedicated random ORVEX_CONTACT_KEY (at least 32 characters) in .env for local contact encryption and keyed matching. Keep it stable: changing it without a data migration breaks existing lookups and decryption. The smoke suite generates an ephemeral key automatically. Never use production data.

## Local course demo

Use a fresh Compose project for migration 0014 and the fictional Nashik Central branch. Sign in as the owner, open Course catalogue, fill all fields using fictional facts and save a draft. Review the price, tax wording and policy before selecting Approve and publish. Reload to verify persistence. Use Schedule batch to enter future start and end times in IST and total seats. The start must fall within the current publication window. Edit as new revision copies the facts without changing the branch or code. Choose only verified features. Approval publishes the new snapshot; existing batches retain their original revision. While a newer draft exists publish it before adding another batch. Course validity ends at midnight IST after the last valid day. No public listing or messaging is triggered.

## Workspace

Node 22.18.0, pnpm 9.15.0 and Docker Desktop (Linux containers). From the root:

```powershell
pnpm.cmd install --frozen-lockfile --ignore-scripts
pnpm.cmd typecheck
pnpm.cmd lint
pnpm.cmd format:check
pnpm.cmd test
pnpm.cmd test:db
node scripts/smoke.mjs
```

The DB check applies all fourteen migrations and tests both roles in an isolated pgvector container. Smoke uses a unique Compose project with temporary credentials and removes its volumes on exit. Run before starting persistent services (same ports). It exercises a one-connection pool, Redis, Mailpit and ORVEX realm discovery. With Microsoft Edge installed, use `pnpm.cmd test:auth` instead of smoke to also exercise the browser flow and generate screenshots in test-results.

### Accessibility checks

Run `pnpm.cmd test:auth` with installed Edge on Windows. On Linux install the pinned Playwright browser first with `pnpm exec playwright install --with-deps chromium`. The test starts disposable services; stop any persistent workspace first. It checks keyboard focus, skip navigation, simulation submission and logout. It runs axe-core against the ORVEX sign-in page, empty overview, populated simulator, course draft, publication, revision, batch history, lead pipeline, enquiry host page, task queue, duplicate review, populated overview, public home, setup, invitation, team, snooze and public preview pages at 360×800, 768×1024 and 1440×900. It also checks horizontal reflow at 320 CSS pixels. Keycloak itself is not included in axe scans.

Manual follow-up: at 200% browser zoom, tab forward/backward through the dashboard and check the focused control remains visible. With NVDA or VoiceOver, check that skip navigation reaches main content, each scenario has a label, and results are announced without moving focus. Automated scans alone do not establish WCAG conformance.

## Run the staff workspace

1. Copy [.env.example](.env.example) to .env if absent. Set unique random passwords (32+ alphanumeric characters) for ORVEX_CONTACT_KEY, POSTGRES_PASSWORD, ORVEX_APP_PASSWORD, ORVEX_AUTH_PASSWORD, ORVEX_WORKER_PASSWORD, KC_BOOTSTRAP_ADMIN_PASSWORD, ORVEX_COUNSELLOR_PASSWORD, ORVEX_INVITEE_PASSWORD and ORVEX_DEMO_PASSWORD. Never commit them.
2. Run `docker compose up -d`. Wait for [ORVEX discovery](http://127.0.0.1:58080/realms/orvex/.well-known/openid-configuration) to return JSON. Cold starts may take several minutes.
3. Run `pnpm.cmd dev`. Open [Sign in](http://127.0.0.1:3000/sign-in) using 127.0.0.1, not localhost. Choose Continue and use owner with ORVEX_DEMO_PASSWORD. Sign out ends the ORVEX session only; re-entry prompts for login.
4. Run `pnpm.cmd worker` in a second terminal. In Simulator choose a fixture and run it. While stopped, requests remain queued. Timeout ends as UNKNOWN and is not resent. History shows the latest ten fictional runs, not customer metrics.
5. Stop both processes with Ctrl+C then `docker compose down` to retain data. Fresh volumes initialize migrations 0001–0014, local roles and the fictional Northstar owner. Existing volumes are not upgraded by restarting; use a new Compose project name for a fresh demo without deleting old volumes. Keycloak imports the realm once; changing the env password later does not update an imported user.

PostgreSQL localhost:55432 (orvex, postgres for bootstrap only), Redis 56379, Keycloak 58080 (admin local-admin, demo user owner), Mailpit 51025/58025 (SMTP/UI). OIDC issuer http://127.0.0.1:58080/realms/orvex; client orvex-local requires authorization code + S256 PKCE. Local HTTP only: the cookie is HttpOnly, SameSite=Lax, API-scoped, 30 minutes, without Secure. Never deploy this development server. Fictional data only.

Optional storage: set a separate MINIO_ROOT_PASSWORD and run `docker compose --profile storage up -d --build` (API 59000, console 59001, user local-admin). To include it in smoke use `node scripts/smoke.mjs --with-storage` after building and stopping persistent services. Source build remains unverified.

## Local isolation smoke test (PowerShell, Docker Desktop)

Use a fresh, disposable container only. Trust authentication is for this network-disabled test only. Run each command separately from the repository root. Stop on failure; proceed after pg_isready reports accepting connections. The test inserts fictional data and the migration creates cluster roles. Never target a shared database.

```powershell
docker run --rm -d --network none --name orvex-phase0-dbcheck -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17@sha256:1b1eb5b6a5814539681da4115da7c68dba070af277f94e0a771b05d3b2ff4b3a
docker exec orvex-phase0-dbcheck pg_isready -U postgres
Get-Content packages/db/migrations/0001_foundation.sql,packages/db/tests/isolation.sql | docker exec -i orvex-phase0-dbcheck psql -X -U postgres -v ON_ERROR_STOP=1
```

Expect two role checks ending in RESET and exit code 0. Clean up your test container even if SQL failed: `docker stop orvex-phase0-dbcheck`. This standalone check does not start the application.

## Original specification pack

This folder is an implementation-ready research, product, design and engineering blueprint for a controlled Admissions Revenue & Operations OS for adult IT/professional training institutes in India.

Start at [00_START_HERE.md](00_START_HERE.md), then give the complete folder to Codex. `AGENTS.md` contains repository-level rules. The numbered documents cover market, GTM, product, workflows, architecture, database, API, AI, security, integrations, design, tests, operations, build sequence and sources.

This pack does not contain the completed application, provider credentials, a production deployment, customer contracts, legal approval, or proof of product-market fit. Live WhatsApp, real payments and production data are deliberately gated. The local application specified here must work with fictional seeds and mock providers.

## Document index

1. Market research and client definition
2. GTM, pilot and economics
3. Product requirements
4. Domain workflows and metrics
5. System architecture/protocols
6. Database and tenancy
7. API/events
8. AI runtime/evaluations
9. Security/privacy/India controls
10. Integrations
11. Complete UI/UX design
12. Testing/release gates
13. DevOps/runbooks
14. Codex build sequence
15. Sources/ADRs/open decisions

Specification version 1.0 — research snapshot 21 December 2026.

