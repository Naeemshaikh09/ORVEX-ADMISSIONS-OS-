# Phase notes

## 2026-12-23 — CI formatting remediation

GitHub Actions Foundation workflow failed on initial push (commit 9036135) due to Biome formatting violations in 9 files. Root cause: booking feature implementation (Phase 2b) introduced compressed code formatting that violated project formatting standards.

Applied `pnpm exec biome format --write` to fix spacing, line breaks, and template literal formatting in:
- apps/api/server.ts (booking routes, error handlers)  
- apps/web/app/app/northstar/leads/page.tsx (stage update UI)
- apps/web/app/workspace-nav.tsx (calendar label)
- packages/db/src/booking.ts, packages/db/src/leads.ts (booking/lead functions)
- packages/db/tests/booking.integration.test.ts (test fixture)
- packages/runtime/src/booking.ts, packages/runtime/src/openapi.ts, packages/runtime/src/responses.ts (schemas)

Local verification: `pnpm format:check` (66 files, no violations), `pnpm lint` (pass, 1 info), `pnpm typecheck` (pass), `pnpm test` (37 unit tests pass), `pnpm client:check` (pass). No functional changes. Pushed as commit ab982ab.

Remaining CI verification: `pnpm test:db` and `pnpm test:auth` require running Docker services (not executed locally during this remediation session).

## 2026-12-23 — Phase 2b: two-way local inbox

Migration 0014: personal read positions, encrypted reply drafts and idempotency records with forced actor and organization RLS. Web messages bind to the current session, branch and active permission. Recognized stop phrases withdraw session permission instead of creating chat text. The staff SSE stream checks the authenticated session and membership on each tick, sends only opaque invalidation cursors, and uses a 15-second polling fallback. Widget retrieval remains polling-based. Updated OpenAPI and TypeScript declarations (29 paths, 34 operations).

Local evidence: `pnpm.cmd test:auth` passed with Edge: SSE connection, visitor message visible without manual refresh, message replay, personal read state, draft persistence and owner isolation, STOP, blocked reply and post-withdrawal inbound denial. Reviewed mobile inbox screenshot. `pnpm.cmd test:db` passed all 14 migrations and actor/tenant checks. Initial unit and type checks caught the missing visitor author schema and SSE identity narrowing; fixed both. Regenerated with `node --import tsx scripts/openapi.mjs` and `pnpm.cmd client:generate`. Final `pnpm.cmd test` (37), `pnpm.cmd typecheck`, `pnpm.cmd lint`, `pnpm.cmd format:check` and `pnpm.cmd client:check` passed. Browser run preceded the schema/type fixes.

No live integration. Remaining: cursor history, stream load and reconnect testing, broader language evaluation, external delivery and booking workflow.

## Phase 2a — Staff web inbox (partial FR-06/10)

Migration 0013 adds forced RLS, session-specific conversations and append-only encrypted entries. Smoke verifies both tables have forced row security. Updated generated OpenAPI and client types (28 paths, 32 operations). No live integrations or automated sends.

Local passes: `node --import tsx scripts/openapi.mjs`, `pnpm.cmd client:generate`, `pnpm.cmd client:check`, `pnpm.cmd test` (36 cases), `pnpm.cmd test:db` (13 migrations, tenant isolation and private note mutation denial), `pnpm.cmd lint`, `pnpm.cmd format:check`, `pnpm.cmd typecheck`.

First `pnpm.cmd test:auth` timed out waiting for a visitor reply. Separated polling and withdrawal quotas, tightened assignment checks and made the test wait for persisted note, committed reply and successful widget read separately. Edge rerun passed with both sessions, rejected stale epoch, private note isolation, reload, withdrawal blocking and idempotent release. Reviewed 360px and 768px inbox screenshots. 84 host-page axe scans reported no violations. Cross-origin iframe accessibility and production delivery not verified.

## Phase 1j — Contact suppression and privacy intake

Migration 0012 adds tenant-scoped contact stops, rights cases and an effective web permission view. An owner can record a contact stop without closing a lead or cancelling internal review. A visitor can file a request after withdrawal within the same active visit. Review is not identity verification or fulfilment. No personal data exported, modified on request, erased or sent externally.

Local passes: `node --import tsx scripts/openapi.mjs`, `pnpm.cmd client:generate`, `pnpm.cmd client:check` (25 paths, 29 operations); `pnpm.cmd test` (34 cases), `pnpm.cmd typecheck`, `pnpm.cmd lint`, `pnpm.cmd format:check`, `pnpm.cmd test:db` (12 migrations, tenant separation, old and new web grants blocked), `pnpm.cmd test:auth` (Edge: duplicate deletion request, owner review, counsellor denial, suppression retained on another visit, lead and task preserved). 81 host scans reported no violations. Reviewed mobile queue and tablet opt-out screenshots. No external activation. Provider retry races, manual accessibility, rights verification and fulfilment remain untested.

## Phase 1i — Signed local widget and client types

FR-07 partial. Added isolated Northstar and Vertex fixture bindings, per-frame CSP, single-use ticket exchange, and explicit branch filtering at read and capture. Use a fresh Compose project for the updated seed and leave port 3200 free. No new secrets, production domains, real data or live provider activation.

Local verification: `pnpm.cmd add -Dw --save-exact --ignore-scripts openapi-typescript@7.10.1`, `pnpm.cmd install --offline --frozen-lockfile --ignore-scripts`, `node --import tsx scripts/openapi.mjs`, `node node_modules/openapi-typescript/bin/cli.js spec/openapi.json`, `pnpm.cmd client:check`, `pnpm.cmd test` (31 cases), `pnpm.cmd typecheck`, `pnpm.cmd lint`, `pnpm.cmd format:check`, `pnpm.cmd test:db` and `pnpm.cmd test:auth` passed. Edge verified both host frames, denied missing and replayed tickets, rejected the wrong parent, returned no Northstar courses to Vertex and refused the foreign course ID. Unit checks cover expiry and modified tickets. Reviewed the mobile enquiry screenshot. Browser checks preceded the type-only session import. Hosted CI, production site provisioning, cross-process state and full widget accessibility remain unverified.

## Phase 1h — Local API coverage and workspace navigation

Generated [OpenAPI 3.1](spec/openapi.json) from source contracts for 22 paths and 26 operations. Shared workspace navigation reflects the current page and role. Tasks now load additional cursor pages. Documented required credentials and optional MinIO in the example environment without adding secrets.

Local verification: `node --import tsx scripts/openapi.mjs` generated the document. `pnpm.cmd test:auth` passed in Edge before the interrupted configuration review, including representative wire schema checks, task pagination with equal due times, rejection of task cursors on leads, and counsellor navigation. Reviewed mobile tasks and tablet leads. After resuming, `pnpm.cmd test:db` passed all eleven migrations and existing SQL suites. Added two template regression cases; fixed an initial type error by checking NODE_ENV before parsing. Final `pnpm.cmd test` (29 cases), `pnpm.cmd typecheck`, `pnpm.cmd lint` and `pnpm.cmd format:check` passed.

No live activation. This is coverage of implemented endpoints, not acceptance of the full pilot. Generated clients, multi-site widget authorization, broader consent and identity workflows, manual accessibility review, optional storage and hosted CI remain open.

## Phase 1g — Team lifecycle, task snooze and public preview

Migration 0011, owner-only counsellor revocation, unused branch archival, task snooze with reason, public navigation and local pilot request storage. Updated setup OpenAPI. No new environment variables, external sends or live billing.

Passed: `pnpm.cmd test:db` (11 migrations), `pnpm.cmd test` (24), `pnpm.cmd typecheck`, `pnpm.cmd lint`, `pnpm.cmd format:check` (reran after formatting all new public pages), `pnpm.cmd test:auth` (Edge: public pages, consent rejection, persisted reference replay, blocked archive, revocation denying existing session, archive, snooze persistence and task completion). 75 host-page scans reported no automated violations. Reviewed tablet home/team and mobile contact/snooze screenshots. Adjusted accepted invitation copy after browser run. Hosted CI, manual assistive technology and production legal review pending.

## Phase 1f — Local branch onboarding and invited sign-in

Added Northstar owner setup with daily IST hours, version checks, scoped invitation issue/revoke and verified account activation. Added a local home page and a generated setup-only OpenAPI document with a drift test. No email or external provider activation. New ORVEX_INVITEE_PASSWORD and fresh local database and realm required; see README.

Local checks: `pnpm.cmd test:db` passed (10 migrations; expired/revoked/wrong email/wrong subject and replay denied). `node --import tsx scripts/openapi.mjs` generated the setup schema. `pnpm.cmd test` passed 22 cases; `pnpm.cmd lint`, `pnpm.cmd typecheck`, `pnpm.cmd format:check` passed.

First `pnpm.cmd test:auth` timed out before the invited account reached Keycloak. Changed the sign-in page referrer policy to same-origin, retained strict POST origin validation and asserted the redirect. Rerun passed in Edge: branch creation, idempotent hours update, stale 409, invitation issuance, separate invited login, accepted status, access denials and scoped tasks. 45 automated host-page scans reported no violations. Reviewed mobile home and pending invitation plus tablet setup screenshots. No invite code in screenshots. Hosted CI and production controls not verified.

## Phase 1e — Owner metrics, repeat enquiries and overdue review

Final `pnpm.cmd test:auth` passed in Edge on fresh disposable services. Verified exact-match confirmation retained task/assignee, owner metrics and drill-down, one escalation audit and outbox event, closure clearing the flag from active counts, signed cursor ordering and rejection of altered/filter-mismatched cursors, and denied counsellor access to metrics. Verified business 429 followed by session 200, logout 204 and signed-out 401; revoked owner cookie also rejected. All 36 host-page axe scans reported no violations. Cross-origin widget internals and manual assistive technology checks are not covered.

Migration 0009 adds an internal escalation marker, restricted worker routing, audit and outbox. Added current all-branch counts and pipeline drill-downs, signed cursor pages, and review of an exact duplicate interest. Confirming adds a timeline event without overwriting the assignment or next action. No destructive contact merge, external notification, real customer data or live activation.

Local passes: `pnpm.cmd test:db` (nine migrations and isolation checks), `pnpm.cmd test` (18), `pnpm.cmd typecheck`, `pnpm.cmd lint`, `pnpm.cmd format:check`. Initial `pnpm.cmd test:auth` timed out waiting for sign-in after logout. On retry logout returned 204 and redirected but old-cookie verification got 429 instead of 401. Split local business, auth and logout quotas; retained the replay assertion. Reviewed tablet metrics and mobile repeat form; removed empty intake panel during review.

Remaining: distinct-identity merge, server-wide text search, snooze, per-user production quotas, period/branch reporting, response and attendance metrics. Free-text search covers loaded rows only.

## Phase 1d — Local web intake to counsellor task

Migration 0008, isolated fixture form, published course revision binding, permission history and withdrawal, web capture and assigned task dashboard. Counsellor A has a separate Keycloak credential. See README for fresh volumes and new password. Scope: FR-01/04/07/09/14 partial. No live delivery, real customer contacts or production activation.

Passed locally: `pnpm.cmd typecheck`, `pnpm.cmd lint`, `pnpm.cmd format:check`, `pnpm.cmd test` (18), `pnpm.cmd test:db` (8 migrations and existing isolation cases), `pnpm.cmd test:auth` (Edge and pooled membership). Verified missing session, foreign origin, adult/permission checks, staff review intake, withdrawal, separate counsellor login, denied catalogue and owner CRM, denied another assignee's lead, task completion and next action. Reviewed 360px enquiry and 768px task captures. Thirty host-page axe scans reported no violations; this does not verify the cross-origin form internals. Hosted CI not run.

Remaining: single-site fixture only, no chat, session recovery, real outbound consent, production embed configuration, escalation or contact rights tooling.

## Phase 1c — Manual adult lead pipeline (FR-04, FR-05, FR-09 partial)

Added migration 0007, two fictional branch assignees and the owner Leads page. Manual intake requires a published course, affirmative adult status, normalized email or phone and future IST next action. Contacts encrypted and masked; tenant-specific matching and database uniqueness prevent duplicate open interests. Assignment, explicit outcomes, completion/replacement, closure, versioned history, audit and outbox writes share transactions. No marketing consent, external calls or sends.

Local verification:

- `pnpm.cmd --filter @orvex/runtime add --save-exact --ignore-scripts libphonenumber-js@1.12.33`; `pnpm.cmd typecheck`, `pnpm.cmd lint`, `pnpm.cmd format:check` passed; `pnpm.cmd test` passed 16 cases.
- `pnpm.cmd test:db` passed on PostgreSQL: seven migrations, tenant isolation, foreign contact rejection, duplicate active lead and duplicate open follow-up constraints.
- `pnpm.cmd test:auth` passed on disposable services with Edge. Asserted unconfirmed adult and past due rejection, normalized duplicate, masked readback, reassignment, stale version conflict, qualification, next action replacement, four timeline records after reload, and idempotent closure. 24 axe scans reported no violations. Mobile and tablet review identified native select truncation; added a wrapping selected-course summary.

Setup change: use a fresh Compose project and set a dedicated ORVEX_CONTACT_KEY as described in [README](README.md). Owner-only demo, one identity per contact, latest 50 leads, no staff sign-in, merge, escalation or web intake yet. No hosted CI or live provider activation.

## Phase 1b — Owner revisions and batch scheduling (FR-03)

Migration 0006 adds allowlisted course features and tenant-scoped batches pinned to a published revision, branch and mode. Creating a revision appends a snapshot. Approval switches the published pointer; existing batches keep the old snapshot. Start/end input is IST, stored as timestamptz. Total capacity does not imply available seats. Local only, no sends or payments.

Local passes: `pnpm.cmd test:db` (six migrations, draft and foreign branch rejected, cross-tenant visibility denied), `pnpm.cmd test:auth` (Edge: invalid dates/capacity, stale request, IST conversion, new draft retains prior publication, second approval, original batch binding after reload; 21 axe scans, no violations reported). `pnpm.cmd test` (13 cases), `pnpm.cmd typecheck`, `pnpm.cmd lint`, `pnpm.cmd format:check`. Browser test preceded a final compatibility adjustment for pre-0006 request keys.

Remaining: revision diff beyond fee summary, delegated permissions, batch rescheduling/cancellation, public preview and generated OpenAPI. No production activation.

## Phase 1a — Initial catalogue publication (FR-03 partial)

Migration 0005, fictional branch, owner-only draft and publication endpoints and local catalogue screen. Tenant and branch FKs, RLS, integer paise, inclusive IST expiry day, request keys, optimistic versions, immutable published facts, audit and outbox. No customer-facing send or live effect.

Local passes: `pnpm.cmd test` (11), `pnpm.cmd typecheck`, `pnpm.cmd format:check`, `pnpm.cmd lint` (fixed initial null-character regex error), `pnpm.cmd test:db` (five migrations, foreign branch rejection, expiry, immutable approval and fee), `pnpm.cmd test:auth` (Edge: owner draft ₹10,250.05, persisted 1025005 paise, foreign workspace 404, stale and repeated approval 409, publish and reload; 15 axe scans with no reported violations). Reviewed mobile draft and tablet publication screenshots. No hosted CI run.

Pending: revision editor, approved claims, batches, delegated roles, pagination, generated OpenAPI, public preview and CRM. Existing databases are not automatically migrated.

## 2026-12-21 — Phase 0c keyboard and accessibility regression

Added a skip link, focusable workspace destinations, accessible result announcements, minimum control heights and a focus-preserving busy button. Local Windows uses Edge; CI now requests Chromium and runs the browser suite rather than only the service smoke check.

Local passes:

- `pnpm.cmd add -Dw --save-exact --ignore-scripts axe-core@4.11.1` and `pnpm.cmd install --offline --frozen-lockfile --ignore-scripts`.
- `pnpm.cmd lint`, `pnpm.cmd typecheck`, `pnpm.cmd format:check`, `pnpm.cmd test` (9 cases), `pnpm.cmd test:db` (four migrations and role checks).
- `pnpm.cmd test:auth` on fresh disposable services: pooled membership, sign-in, workspace keyboard focus, refresh, worker results, logout and replay passed. No axe violations reported by the selected WCAG A/AA rules for sign-in, empty overview and populated simulator at 360×800, 768×1024 and 1440×900. All three states passed horizontal reflow at 320 CSS pixels.

Not a WCAG certification. Manual screen-reader and 200% browser zoom checks, hosted CI and a separate clean-clone install remain unverified. No live providers.

## 2026-12-21 — Local owner delivery simulator

Migration 0004 adds forced tenant isolation and a narrow worker routing function. Separate worker role, atomic requests, idempotent command replay, audit and in-page dashboard history. No external sends. Local PostgreSQL-only fixture consumer, not the general BullMQ dispatcher.

- `pnpm.cmd test:db`: all four migrations and existing role checks passed.
- `pnpm.cmd test`: nine unit cases passed. `pnpm.cmd typecheck` and `pnpm.cmd format:check` passed. `pnpm.cmd lint` initially flagged the status region and effect dependencies; passed after fixes.
- `pnpm.cmd test:auth`: pooled integration and Edge passed. Verified foreign workspace 404, missing CSRF 403, invalid fixture 422, repeated command returning same ID, changed payload 409, queued before worker start, one delivered row despite duplicate updates, unknown timeout, blocked disabled channel and logout replay. Captured simulator at 360/768/1440 and reviewed mobile and tablet. No live effects. Temporary test infrastructure removed by smoke cleanup.
- Deferred: general dispatcher, real provider contracts, rejection/signature/rate-limit fixtures, full accessibility and release gates.

## 2026-12-21 — Phase 0c local staff sign-in

`pnpm.cmd test:db` passed with 0001, 0002 and 0003 in order and both role isolation suites. Reviewed the 360px sign-in and 768px overview captures. The test project removes its own temporary data after execution.

Express and Next.js share a loopback development server. Added OIDC state/nonce/PKCE, separate application/auth DB logins, hashed session and CSRF records, sign-in and Northstar overview. Local HTTP exception only; no production deployment, MFA, workspace switch or invites. Pending login challenges are in memory and expire after five minutes.

Local commands: `pnpm.cmd install --ignore-scripts`, `pnpm.cmd test` (7 passed), `pnpm.cmd format:check`, `pnpm.cmd lint` (style suggestions), `pnpm.cmd typecheck` (initial Next import/handler type errors, passed after adapter fix). `pnpm.cmd test:auth` passed against disposable PostgreSQL, Redis, Keycloak, Mailpit and headless Edge: pooled isolation, anonymous 401, malformed callback 400, DB readiness, owner sign-in, foreign workspace 404, invalid origin/missing CSRF 403, logout and revoked cookie replay 401. Screenshots at 360/768/1440 under test-results. Not a full accessibility or security review.

## 2026-12-21 — Core services and membership reads (partial FR-01)

Added local Keycloak realm and fictional owner seed, restricted membership lookup and transaction-local org/actor scope. Storage now opt-in. CI definition includes the core smoke test.

Passed locally: `pnpm.cmd install --ignore-scripts`, `pnpm.cmd typecheck`, `pnpm.cmd lint`, `pnpm.cmd format:check`, `pnpm.cmd test` (7 cases), `pnpm.cmd test:db` (both migrations and role isolation), `node scripts/smoke.mjs` (PostgreSQL, Redis, ORVEX realm discovery, Mailpit and one pooled integration case). Temporary test volumes removed.

Pool test uses a supplied fixture identity, not a verified browser session. Active owner read, denied revoked/unknown membership and wrong issuer/subject, cleared scope after commit/rollback. Still pending: browser login, session and CSRF, branch capabilities, writes, API/worker/UI, optional MinIO and hosted CI. No external activation.

## 2026-12-21 — Phase 0b

Added strict TypeScript workspace, pinned pnpm lock, test workflow, local-only environment parser, allowlisted logging, OTel API wrapper (no exporter), Compose infrastructure and disposable checks. Original migration unchanged.

Passed locally:

```powershell
pnpm.cmd install --ignore-scripts
pnpm.cmd install --offline --frozen-lockfile --ignore-scripts
pnpm.cmd typecheck
pnpm.cmd lint
pnpm.cmd format:check
pnpm.cmd test
pnpm.cmd test:db
pnpm.cmd exec biome check scripts
```

Seven unit cases. Both DB roles passed on pgvector PostgreSQL 17 with vector and btree_gist extensions installed in test. Biome reported five informational style suggestions for scripts. Empty Compose credentials rejected. MinIO pulls failed (Hub denied, Quay 401); switched to upstream release source build. First smoke run timed out on Keycloak discovery; extended retry window.

Hosted CI, application login, end-to-end UI and production readiness not verified. Next: scoped application connections and local OIDC realm.

## 2026-12-21 — Phase 0a

Added planning, ADR, traceability, initial SQL migration and two-organization test. Partial SEC-01/02 and FR-01/02/12 evidence only. PostgreSQL 17 image digest in [README](README.md).

Executed successfully in PowerShell:

```powershell
docker desktop start
docker run --rm -d --network none --name orvex-phase0-dbcheck -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17
Get-Content packages/db/migrations/0001_foundation.sql,packages/db/tests/isolation.sql | docker exec -i orvex-phase0-dbcheck psql -X -U postgres -v ON_ERROR_STOP=1
docker stop 79f6f0d7702b6b9e51b8b2726fe18eeea8e351ee428b561e5402e56d72e42b56
rg -c '^\| FR-' spec/TRACEABILITY.md
```

SQL exit 0: both roles denied unscoped reads/inserts and foreign tenant audit inserts; composite FK denied foreign branch; valid audit insert succeeded; scope reset after commit and switched on same connection. Matrix: 25 rows. Container removed. No live integrations.

Not tested: actual application pool, authorization, worker event routing, outbox delivery, UI or full release suites. No runnable app yet. Next: Phase 0b in [plan](PLAN.md).
