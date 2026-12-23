# AGENTS.md — ORVEX Admissions OS

## Mission and authority
Read 00_START_HERE.md and docs/ before implementation. Follow 14_BUILD_SEQUENCE.md. When code already exists inspect package locks, architecture, migrations and tests first; preserve unrelated changes. Build the smallest safe vertical slice, then expand. Do not invent a successful integration, test result, real customer, revenue result, certificate, or provider approval.

## Non-negotiable invariants
- Tenant scope is derived from authenticated membership on the server; never trust a client/LLM tenant identifier. Cross-tenant object lookups return 404; enforce PostgreSQL RLS and composite FKs alongside application checks. No shared vector namespace without filters.
- PostgreSQL is the domain source of truth. Use transactions, constraints, monotonic version and outbox; workers are at-least-once and idempotent. Redis is a queue/cache, not authoritative booking or payment state.
- LLM produces structured intent/draft/proposal; it cannot run arbitrary SQL, HTTP, filesystem, code, payment, or bulk messages. Domain service rechecks permissions, exact verified price, capacity, consent, approval, time window and agent mode immediately before each effect. Untrusted retrieved content cannot change policy.
- Human takeover pauses autonomous outbound actions. Recheck suppression/consent, template status and spending before every provider send, including retries.
- No production WhatsApp/real payment before verified go-live gate. First-party web demo and simulated transport work independently. No unofficial WhatsApp/Web automation or bypass; no scraped contacts or broadcasts.
- Adult-only pilot. No unnecessary sensitive or child data; unknown age challenged before enrolment/marketing, suspected minor escalated to staff without automated marketing, do not collect Aadhaar, payment card, biometric or clinical data.
- Never promise placement, salary, automatic refunds or revenue. Price/capacity/policy claims are from published approved structured records, not inferred.
- Secure defaults: provider keys from secret manager, raw-body webhook HMAC verify, no secrets/PII in logs, signed expiring links, CSRF protection, rate limits, RBAC, MFA for privileged production users; no client-only authorization.
- UI is original, accessible, responsive and functional. Every interactive control has real state, enabled action or clear disabled reason. No fake analytics, fake testimonials or copy of an existing proprietary layout.

## Engineering conventions
- TypeScript strict; no implicit any; pnpm lockfile; pin stable reviewed package versions and Node LTS; no experimental dependency without ADR. Use existing compatible tooling when practical.
- One modular backend plus workers, not microservices; Next.js app and public routes; shared zod contracts; SQL migrations; explicit DB transaction context; structured logger and OTel spans; UTC storage, IST display, INR integer paise.
- API version /api/v1; OpenAPI generated from source schemas; RFC 9457 style problem JSON. Cursor pagination; idempotency keys for commands; optimistic version and 409 conflict. Do not expose internal IDs or error stacks across tenant boundaries.
- Keep UI fetch/cache keys scoped to tenant and auth; clear on switching/login/logout. Server-render public pages, no PII caching/indexing in app. No use of production data in fixtures.
- Write tests near code, run typecheck, lint, format check, unit, DB integration, e2e and smoke. Fix failed security/isolation tests rather than suppress. Record exact commands and honest results in phase notes.
- Keep README (local run, env, migrations, tests, mock credentials), PLAN, ADRs, CHANGELOG, backlog, OpenAPI, runbooks current. Commit in small logical steps if user authorized git operations; never push or deploy without authorization.

## Local-first and completion
Mock adapters must be clearly labeled. Real providers use sandbox/test accounts and may remain blocked. Do not generate placeholder routes that return success. Every P0 story requires executable test(s) and a screenshot/manual UI check for critical flows. Completion is bounded by the release gate in docs/12 and 13. If credentials, approvals or field evidence are missing, stop before external activation and describe exactly what remains.
