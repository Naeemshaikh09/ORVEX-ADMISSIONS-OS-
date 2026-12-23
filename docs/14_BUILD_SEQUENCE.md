# 14 — Codex implementation sequence

## Operating instructions

Codex first reads all specs, inventories repo, creates `PLAN.md`, `spec/TRACEABILITY.md`, ADR-0001 architecture, risk register and implementation checklist. Ask only when decision materially changes scope; otherwise use defaults here and record assumptions. Implement vertical slices with real persistence and tests. No huge single code dump, static mock masquerading as app, provider credentials, deployment or git push without authorization. After each phase run checks and update CHANGELOG/traceability/open issues/screenshots.

## Phase 0 — Foundation

Deliver monorepo layout, pnpm frozen lock, TS strict, env schema, Docker Compose Postgres/pgvector Redis Keycloak MinIO Mailpit, fixture provider, CI, logger/redaction, OTel skeleton, health/readiness. Next public/app shells with owned tokens/components, accessible auth pages. Express API error/auth/CSRF/request ID; DB migration roles and transaction scope; initial org/user/membership/branch/audit/outbox tables + FORCE RLS and tests. Seed fictional tenants/users. README fresh-start ≤30 minutes excluding image download.

Gate: fresh clone/compose/migrate/seed/sign-in; tenant isolation test; lint/type/unit/integration; no secrets; app at responsive sizes.

## Phase 1 — Catalogue + CRM vertical slice

Implement course/version/publish, branch/batches, contact identities, leads/transitions/assignment/tasks/timeline; APIs/OpenAPI; public product pages and onboarding; app Overview empty state, Catalogue editor/publish, Leads list/detail/transition, Tasks. Manual lead form and first widget session/inquiry with notice/adult flow. Audit, optimistic concurrency and idempotency. Metrics from real fixture events only.

Demo: owner creates/publishes course; visitor asks via widget; lead appears; counsellor assigns/qualifies/sets task. No model needed.

## Phase 2 — Inbox + bookings

Conversation/messages/internal notes, web/mock transport, SSE/poll fallback, takeover/epoch, message states; demo sessions/resources/holds/confirmation/reschedule/cancel/attendance; atomic constraints and race tests; calendar UI/agenda. Due job/outbox/worker and reminder staff tasks. Dashboard response and booking metrics.

Demo: two prospects race last seat, one succeeds; staff sees persistent messages/status, takes over; reschedule atomic; attendance recorded.

## Phase 3 — Controlled AI

Fixture model, provider port, intent/schema, structured catalogue exact facts, approved knowledge ingest/search, prompts/version/evidence, policy engine, modes OFF/SHADOW/DRAFT/GUARDED UI and approval queue. Eval corpus minimum specified, red-team and cost limits. No real LLM required; optional staging adapter behind environment flag and current docs. Guarded mode disabled unless test gate.

Demo: multilingual fee/query/demos, expired fee refusal, placement/minor/payment/prompt-injection handoff, opt-out deterministic; exact evidence displayed.

## Phase 4 — Consent, imports, privacy and reports

Consent events/current projection, opt-out races, privacy requests/export/erasure with tombstones, retention jobs, CSV preview/commit/rollback/export formula safety, cohort/period reports and drilldowns, usage metering/caps. Owner privacy/settings/audit screens; accessibility complete. Add synthetic 100k benchmark and query plans.

## Phase 5 — Admissions and money

Applications/admissions state machines; obligation/receipt/refund ledger and finance UI; manual verified flow; assisted attribution. SaaS plan config and entitlement/grace. Razorpay mock then test adapter after credentials, raw webhook verification/dedup/reconcile. No tuition live collection unless distinct approved design. Money concurrency/security tests.

## Phase 6 — Optional external connectors

Only after explicit go-live decision: official WhatsApp test adapter and onboarding/template/health/cost gates; Google Calendar test mirror; transactional email. Each adapter contract, sandbox tests, health/fallback/disconnect. If eligibility/credential missing, deliver mock + documented blocker, do not fake.

## Phase 7 — Pilot hardening

Security/accessibility/performance/reliability, restore and kill switch drills, production deployment templates, privacy/terms placeholders replaced by reviewed text, ops UI, alerts/runbooks, support grant, full traceability. Independent review findings fixed. One canary tenant shadow/draft only after user authorizes deployment and client/legal/provider prerequisites.

## Phase deliverable template

For every phase: scope completed and FR IDs; architecture/migration/ADR; exact commands/tests and truthful pass/fail; screenshots at 360/768/1440; performance/security concerns; feature flags; demo steps; deferred/blockers; data/provider side effects (should be none until approved); next phase. No completion claim when test skipped.

## Coding details that must not be missed

- Server membership + branch permission middleware is not sufficient alone: repository requires transaction tenant context and RLS. Background jobs set trusted org from stored event and use worker role.
- Use domain command services in API and workers; no direct route/worker SQL mutation. Use explicit state transitions and aggregate version.
- Build outbox/inbox/idempotency before external adapters. Never await provider within DB lock. Store UNKNOWN outcome and reconcile.
- UI queries include org in cache key and reset on logout/switch. Sensitive pages no-store. SSE events omit content and trigger refetch.
- Agent output schema strict; never parse freeform tool suggestions; no chain-of-thought display/log; evidence/brief reason only.
- Exact price/date/capacity comes from typed DB. Retrieval failure is unknown, not “not available.”
- Generate OpenAPI/events/typed client in CI. Validate no diff. Add migration safety/seed deterministic clock.
- Every critical mutation audit; audit failure makes critical command fail transaction. Logging failure should not expose data; buffer/alert.
- Accessibility and responsive development per component, not final polish. Public screenshots from actual seeded app once working.
- Never use real business logos, reviews, contact details, placement stats or imported PDF content as demo data.

## Final handoff checklist

`README.md`, `.env.example` with no secrets, compose, migrations/seeds, scripts, OpenAPI, event schemas, TRACEABILITY, ADRs, data dictionary, threat model, runbooks, test/eval/load reports, SBOM/scans, screenshots, demo credentials clearly fictional/local, provider setup docs, backup/restore result, release checklist, list of implemented/deferred and known limitations. Archive spec version and commit SHA. User gets local commands and safe next action. Do not require paid API for local evaluator.

