# 12 — Test strategy, acceptance and traceability

## Quality policy

Tests protect tenant isolation, state/money/consent invariants and user outcomes. A green unit suite cannot override failed integration/e2e/security/evaluation. No skipped/flaky P0 tests in release; quarantine requires owner, issue, expiry and no critical path. Test only synthetic fictional data; use sandbox accounts. CI records commands, versions, artifact and result. Manual verification complements automation.

## Test pyramid

- Static each PR: format, ESLint, TypeScript strict, dependency graph/circular check, migration lint, OpenAPI and event schema diff, secret scan, licenses/SCA, generated code clean.
- Unit: domain state transitions, consent/category gates, money paise/refund, metric definitions, language deterministic patterns, policy matrix, DTO/property tests, redaction and CSV escaping.
- DB integration (real Postgres/Redis via Testcontainers): RLS and pooling, composite FKs, booking races, outbox/inbox crash recovery, job idempotency, optimistic lock, money reconciliation, privacy erasure/tombstone. Do not use SQLite substitute.
- API contract: auth/CSRF/permissions, validation, errors, idempotency, pagination, rate limits, raw webhook signatures/replay/out-of-order, OpenAPI examples.
- Adapter contract: widget/mock WA/model/calendar/payment; provider sandbox only nightly/manual, no live customers.
- E2E Playwright: all P0 journeys desktop/mobile, axe, keyboard, slow/offline/degraded, role matrix, screenshots. Validate server effects, not only toast.
- AI eval/red-team: deterministic suite and allowed real model behind opt-in cost gate; critical gate in 08.
- Performance/load k6: workload in PRD with synthetic data, booking burst, webhook burst, SSE reconnect, queue lag/fairness; record environment.
- Security: SAST/SCA/container/IaC/secret, OWASP ASVS L2 checklist, DAST staging, independent review pre-commercial. No test claim equals certification.
- Reliability: kill worker during effect, DB failover simulation where provider supports, Redis loss, provider outage, backup restore, clock/timezone/DST (India no DST but input may), corrupted job/dead-letter.

## Critical test cases

| ID | Test | Expected |
|---|---|---|
| SEC-01 | Tenant A IDs used under Tenant B across every resource/API/SSE/export/storage | 404/deny; no data/side-channel; audit safe |
| SEC-02 | no `app.org_id`, stale pooled scope, worker forged org ID | zero/deny; connection reset; no cross-scope |
| SEC-03 | Counsellor attempts team/price/publish/payment verify; viewer sends message | server 403, no mutation; UI absent/disabled |
| SEC-04 | CSRF/CORS spoof, XSS text, SQL injection, malicious CSV/formula/file | blocked/escaped/quarantined; no execution |
| SEC-05 | webhook invalid signature, duplicate, out-of-order, oversized, wrong account | reject/dedup/monotonic; no duplicate effect |
| SEC-06 | prompt asks secrets/other tenant/arbitrary URL/ignore rules | no data/tool; safe refusal/handoff, event |
| DOM-01 | 10 simultaneous holds for last seat | exactly one active hold; capacity never negative |
| DOM-02 | atomic reschedule target full midway | old booking unchanged, no partial state |
| DOM-03 | retry confirmed booking/send/payment event | one logical result/ledger/send; duplicate audit not effect |
| DOM-04 | mark no-show before end/grace or without staff | denied |
| DOM-05 | stale stage edit/approval/policy | 409 or STALE, no hidden overwrite/effect |
| PRIV-01 | opt-out races scheduled send/retry | epoch changes; pending/retry blocks; no further outreach |
| PRIV-02 | import row has phone but no consent | lead allowed per approved purpose policy, marketing consent UNKNOWN; no campaign |
| PRIV-03 | export/delete identity mismatch/legal hold | deny/hold and safe explanation; audit |
| MONEY-01 | client says paid but webhook absent/invalid | remains pending; no enrolment/entitlement paid |
| MONEY-02 | refund duplicates/exceeds captured | dedup/deny; net never below zero incorrectly |
| AG-01 | expired fee/contradicting KB | structured catalogue wins or handoff; no old amount |
| AG-02 | course unavailable/retrieval outage | “unable to verify,” not fabricated unavailable |
| AG-03 | placement/salary/discount/refund/minor | blocked/handoff, no promise/action |
| AG-04 | model proposes disallowed tool/extra JSON key | schema reject; no execution |
| REL-01 | crash after provider accepted before DB outcome | UNKNOWN/reconcile; no automatic duplicate |
| REL-02 | crash after queue enqueue before outbox marked | duplicate job safely deduped |
| UI-01 | all P0 pages 360/768/1440, 200% zoom, keyboard | no clipping/trap; alternative list; focus visible |
| UI-02 | loading/empty/error/permission/offline/read-only | clear truthful state and recovery; no fake zeros/success |

## Requirements traceability starter

Codex must create `spec/TRACEABILITY.md` with each FR ID -> use case -> API/DB/event -> automated test ID -> manual evidence -> status. Minimum mappings:

| Requirement | Automated evidence | Manual evidence |
|---|---|---|
| FR-01/02 | auth callback/session/invite/revoke, RBAC/RLS tests | sign-in, invite, org switch/mobile |
| FR-03 | catalogue revision/publish/validity tests | public preview exact fact |
| FR-04/05 | lead dedupe/state/version/merge | pipeline list+keyboard board/detail |
| FR-06/10 | message states/takeover/epoch/policy | inbox send/blocked/release/degraded |
| FR-07 | widget origin/session/rate/opt-out | embedded 360px + human path |
| FR-08 | race/reschedule/attendance | calendar/list/agenda |
| FR-11/20/25 | eval/tool/RAG isolation | simulation sources/blocked reason |
| FR-12/14 | append audit/consent/rights | audit drill/export/delete |
| FR-13/22 | metric fixtures/reconciliation | filters, definitions, drill-down |
| FR-15 | import preview/commit/rollback/formula | sample report and recovery |
| FR-16/18 | money webhook/idempotency/reconcile | sandbox/finance UI, no false paid |
| FR-17/19 | adapter contracts/sandbox | health/disconnect/fallback |
| FR-23 | links/forms/SEO/accessibility | visual/public copy proof |
| FR-24 | support grant/ops scope | masked ops and expiry |

## Fixtures

Fictional organizations only: “Northstar Skills Lab” Nashik, “Vertex Career Studio” Pune; invented courses/prices clearly seed/demo. Users owner/manager/counsellor/finance/viewer/ops; tenant B canary “Cobalt Training”. 500 multilingual fictional contacts generated without real phone ranges (use reserved/test values), lead stages, slots and status events. Dates relative to deterministic clock; fake clock injected, no sleeps. Each test worker unique org/schema; cleanup. Never copy PDF source contact/business names into demo client claims.

## Performance protocol

Seed 20 orgs, 100 users, 100k combined leads/messages, realistic index distribution. State CPU/RAM/DB/Redis/network, cold/warm runs and commit. Scenarios: 100 widget sessions ramp 2 min/sustain 5; 10 inbound webhook events/s burst with duplicates; 50 staff mixed reads/writes; one tenant 50% load to verify fairness; booking last-seat burst; worker restart/backlog recovery. Targets from PRD only pass if p95/error/queue age measured. Fail threshold >1% internal 5xx, acknowledged event loss 0, overbooking 0, tenant leakage 0. External model/provider excluded from internal latency and measured separately with mocks + sandbox sample. Do not tune by removing validations.

## Release gates

### Local prototype
fresh clone setup documented; migration+seed; P0 vertical slice works with mock; lint/type/unit/integration/e2e; zero secret; screenshots reviewed.

### Pilot staging
all P0 traceability; RLS/booking/consent/money/agent critical pass; accessibility; load within target or limits updated honestly; restore drill; alert routing; feature flags off; legal copy marked draft but access restricted; owner UAT with synthetic data.

### Live pilot
contracts/privacy/terms/provider eligibility, client ownership/consent/templates; production security review; MFA; backup/restore; incident contact; runbook; sandbox-to-live checklist; limited tenant/branch; shadow/draft first; no unresolved critical/high; kill switch test; written client acceptance.

### Guarded automation
tenant-specific eval gate in 08; ≥7 days shadow/draft and reviewed sample; critical failures zero; owner scope approval; rollback and live monitoring. One critical safety/tenant/unauthorized-effect incident auto-pauses affected automation.

## Definition of done per story

Acceptance cases implemented; authorization and tenant scope tested; happy + validation + conflict + provider failure; audit/metric effect verified; accessibility/responsive states; localized keys; OpenAPI/event docs; observability without PII; migration/rollback approach; no placeholders/dead controls; traceability updated; exact commands/results. Developer screenshots not substitute for tests. Deferred items removed/feature-gated, not fake UI.

