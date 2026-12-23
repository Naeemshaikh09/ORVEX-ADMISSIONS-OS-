# 13 — DevOps, reliability and operator runbooks

## Environment topology

Local Docker Compose: Postgres+pgvector, Redis, Keycloak test realm, MinIO, Mailpit/mock provider, API, worker, web. Fixture LLM and channel; no external credential required. Staging: distinct cloud account/project, synthetic data, sandbox providers, restricted access. Production: India region where offered and contract reviewed, separate DB/Redis/bucket/KMS/OIDC/provider apps, no shared keys/network. Do not copy production DB into stage. IaC creates network/subnets/firewalls, services, secret references, backups and monitors; no secret values in state/output. Choose provider after current quote/region/security/egress and restore evaluation, record ADR.

Services: edge/load balancer -> web/API; worker private; managed PG private; Redis private TLS; object storage private; observability egress allowlist. API/worker containers non-root, read-only root, dropped capabilities, tmpfs temp, health/readiness, resource limits. Admin DB and migration job separate from runtime. Egress allowlist provider endpoints/DNS/time/telemetry; LLM no arbitrary URL. Clock sync. Container images minimal pinned digest and SBOM.

## CI/CD

PR: install frozen lock, format/lint/type, unit, schema/OpenAPI diff, migrations on empty and previous snapshot, integration, e2e key paths, axe, secret/SAST/SCA/license/container/IaC scan, build/SBOM. No untrusted fork with secrets. Branch protection and review for migrations/security/policy.

Main: immutable image tagged commit, signed/provenance where supported, deploy staging, migrate expand, smoke, full e2e/eval/load smoke, manual approval for production. Production canary one instance/tenant feature flag, health, then rollout; contract additive first. Destructive contract migration later after old code retired and backup/restore. Never auto-deploy live side-effect flags. Rollback app image; database forward-fix/compatible migrations, not blind down migration. Record release/change owner/time/artifact/migration/flags/test evidence.

## Observability

Structured logs: timestamp, severity, service/version/env, request/correlation/trace, org safe opaque ID, actor type, route, status, duration, event/job/provider safe ID, outcome/error code. Redact headers/cookies/body/text/email/phone/token/payment; logger denylist and tests. Traces across HTTP/outbox/job/provider with attributes no PII. Metrics:

- HTTP request rate/error/p50/p95/p99 by route class, DB pool/wait/query, Redis, SSE connections.
- webhook verified/rejected/dedup/processing age; outbox unpublished age; queue waiting/active/fail/dead-letter and oldest age per queue/tenant bucket.
- provider accepted/failed/unknown, rate limit/auth/template errors; calendar freshness; payment reconcile lag.
- agent latency/error/token/cost, blocked/handoff/guarded action counts, evaluation revision; no raw input.
- booking conflict/hold expiry/overbooking invariant counter; consent block/opt-out; suspicious cross-tenant denies.
- business operational metrics in product separately; never emit contact IDs to external telemetry.

Initial SLOs: API availability 99.5%; webhook durable acceptance 99.9% valid requests (excluding provider invalid), 99% normalized within 60s; due actions 95% processed within 5 min excluding quiet/provider outage; zero acknowledged event loss/overbooking/cross-tenant. Error budget informs pausing releases. External dependencies separate. Alert on SEV, not every single transient: 5m error >5%, oldest critical queue >2m, webhook auth spike, channel 403, outbox >1m, payment reconcile >15m, model critical policy violation immediate, backup failure, restore overdue, disk/connection saturation. Route and acknowledge.

## Backups and disaster recovery

Pilot: daily encrypted DB backup + managed PITR when affordable, object versioning/retention, config/IaC git but secrets in manager. Commercial target PITR 15 min/RPO ≤15min; RTO ≤4h. Actual capabilities documented. Monthly restore to isolated environment with checks: row counts, migrations, tenant RLS, booking/payment checksums, objects, deletion tombstones; record duration. Redis not backed as truth; regenerate jobs from DB scheduled/outbox. Provider credentials KMS backed according to provider; rotate if restore concern. Backups follow retention/legal hold and deletion ageing. Multi-region only after scale/contract; avoid complexity.

## Runbooks

### Queue backlog/provider outage
1. Confirm provider vs internal via health/metrics, declare incident. 2. Pause affected outbound/agent flag, not inbound ingestion; customer UI says delayed. 3. Preserve outbox/due jobs; no catch-up blast. 4. Fix/scale/retry safe idempotent jobs with rate limit. UNKNOWN sends reconcile/manual. 5. Drain oldest priority and current consent/policy recheck. 6. Validate counts and postmortem.

### WhatsApp token revoked/quality issue
Disable channel automatically on 401/403/revoked status; cancel pending unsent, owner alert in web/email, manual/web fallback. Do not ask token in chat/support. Owner reauthorizes official flow; verify account IDs/templates/consent before explicit resume. Do not replay expired queue.

### Suspected cross-tenant exposure
SEV0: emergency pause app/export/agent as necessary; revoke support/provider/session credentials; preserve logs, engage security/legal, determine scope using audit without spreading PII, meet notification duties, fix/test all tenants, restore safely, communicate verified facts. Never silently delete evidence.

### Payment mismatch
Stop entitlement transitions/refund actions for impacted account; verify raw signed event, provider fetch and local ledger; dedup; finance review. Never mark paid based on screenshot/client. Correct via adjustment row, not edit history.

### Model unsafe response
Pause guarded mode tenant/intent globally as severity requires; preserve safe run metadata/evidence, retract/correct via human if appropriate, notify owner, add regression, revise policy/prompt/model and rerun gate. No automatic restart.

### Data rights/export/delete
Verify requester and tenant authority, legal hold, freeze relevant record changes if needed, generate scoped export in isolated job, signed link, log access, purge link. Erasure/deidentify via job + processor requests; reapply tombstone after restore; completion evidence. Escalate deadlines to privacy owner.

### Restore
Declare target timestamp, stop writes or isolate, restore DB/object, run migrations compatible version, reapply deletion tombstones, verify RLS/checks/payment/booking/outbox, rotate credentials if exposure, bring read-only then controlled writes, monitor. Do not resend outbox already externally accepted; reconcile provider IDs.

### Rollback release
Feature flags first; rollback image to compatible artifact; avoid destructive DB down. Smoke auth/tenant/inbox/booking; inspect queues; document. If data migration issue use forward correction after backup.

## Operational schedules

Daily: backup and alert status, dead-letter, provider auth/templates, cost/spend cap, security alerts. Weekly pilot: dependency updates, queue/provider trends, tenant support hours, permissions/invites, agent blocked sample. Monthly: restore and kill-switch drill, privileged/support access review, key/secret expiry, retention/purge evidence, external price/terms change check, vulnerability patch, SLO/error budget. Quarterly: threat model, vendor/subprocessors, legal/provider terms, disaster tabletop, pricing/COGS, accessibility regression, tenant export/exit drill. Security critical patches emergency; high within 7 days target, medium 30 days, document exceptions.

## Production readiness checklist

- DNS/TLS/HSTS/CSP; verified sender/security contacts; real privacy/terms/contracts; status and support process.
- Production org/roles/MFA/recovery; least DB/IAM; KMS/secrets/rotation; stage/prod separation.
- Migrations reviewed/backed up/restore passed; RLS and data classification/retention jobs.
- Monitoring/alerts/on-call, logs redaction/time sync, CERT-In/legal incident contacts and duties reviewed.
- Provider account owned/authorized, terms eligibility/template/consent/billing; live flags explicit; hard cap.
- Load/security/accessibility/eval/UAT gates; no critical/high or accepted risk documented with expiry.
- One tenant/branch canary; shadow/draft first; rollback/kill switch tested; support staffed.

No public “enterprise-grade”, uptime, compliance or security certification claim until independently evidenced and contractually supported.

