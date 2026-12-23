# 05 — System architecture and technology choices

## Architecture decision
Modular monolith with a web frontend, API gateway/application, independently running worker and durable PostgreSQL + Redis. Separate ingress and background jobs, not separate deployable services for each feature. Single source of truth and cost-controlled pilot. Internal modules can be extracted later based on metrics. First-party widget and official channel adapters use same normalized domain interface.

~~~mermaid
flowchart TD
  V[Adult prospect / first-party widget] --> EDGE[HTTPS gateway / rate limits]
  W[Verified WhatsApp adapter - feature gated] --> EDGE
  B[Owner and staff browser] --> EDGE
  EDGE --> WEB[Next.js SSR / authenticated app]
  EDGE --> API[Node TypeScript API: auth + tenant context]
  WEB --> API
  API --> DOM[Domain modules: CRM, catalogue, bookings, consent, money]
  DOM --> POST[(PostgreSQL: RLS / SQL transactions / pgvector / outbox)]
  POST --> DISP[Outbox dispatcher and due-job scanner]
  DISP --> Q[(Redis / BullMQ)]
  Q --> WK[Worker: orchestration, send policy, sync and reconciliation]
  WK --> DOM
  WK --> AI[Bounded LLM adapter]
  WK --> P[Channel and payment adapters - mock or approved]
  P --> EXT[Provider APIs / webhooks]
  API --> SSE[Authenticated event stream or polling]
  SSE --> B
  API --> OBS[Redacted OTel / logs / metrics]
  WK --> OBS
~~~

Network paths: browser only same-origin HTTPS to app/API; reverse proxy /api/v1 and provider callback routes to API. Embed has separate /public namespace and narrow origin authorization. Provider webhook ingress public but HMAC verified, raw body limits and replay dedup. Internal API/worker DB and Redis on private network, TLS in prod. Worker does not expose internet ports except internal health. No shared public admin endpoint. Use domain service in worker as shared server package, not bypass auth.

## Stack matrix (what, why, alternative, constraints)

| Layer | Choice | Why/implementation constraint |
|---|---|---|
| Language | Node active LTS; TypeScript strict | matches founder JS stack; pin stable compatible Node version, pnpm lock, no shell token secrets |
| Monorepo | pnpm workspaces + Turbo if useful | deterministic builds; do not require Turbo cloud |
| Web | Next.js App Router, stable Next 16 line if supported; React | SEO public, authenticated app; server fetch private; Next Proxy for coarse routing not authorization [S34] |
| UI | Tailwind CSS stable, shadcn/Radix primitives, Lucide, TanStack Query/Table, React Hook Form + Zod | accessible primitives + custom editorial tokens; use own components; avoid default shadcn look |
| Calendar/visual | custom accessible week/list, editable accessible tables, lightweight charts via Recharts | accessible/fallback table, phone agenda; no fake metrics |
| API | Express (stable v5 line), Zod schemas, OpenAPI 3.1 generation | founder familiarity; centralized middleware/error boundary; JSON REST, no GraphQL need |
| DB | managed PostgreSQL supported stable version, e.g. 17/18 with pgvector/btree_gist support verified at setup | atomic bookings and relational integrity, SQL RLS; row security/exclusion [S28,29]; do not rely on latest major blindly |
| Data access | Drizzle ORM with migration SQL for policies, composite FK, exclusion | type safe queries; SQL for critical constraints; use transaction context; no ORM fallback bypass |
| Queue | Redis 7+ compatible managed instance, BullMQ | retries/delayed jobs concurrency, queue at least once [S30]; durable outbox in PG. no Redis-only scheduler |
| LLM | provider interface, official OpenAI JS SDK Responses adapter (or approved compatible model adapter); deterministic fixture adapter mandatory | restricted JSON schema output & typed tools; configure verified model/env, no model name assumed, no fine-tune; [S31,32] |
| Retrieval | structured SQL facts first, pgvector semantic optional + postgres full-text fallback | no separate vector DB; embeddings only permitted text; tenant filter before retrieval |
| Auth | maintained OIDC library (openid-client) + server session store; local Keycloak compose realm; production approved OIDC IdP enforcing verified email/MFA | OAuth authorization code with PKCE/state/nonce; invite and membership local; no homegrown password engine |
| Secrets | cloud secret manager/KMS in production, env only local | per-tenant provider secret encrypted envelope; no secrets in app JS or repo |
| Web realtime | SSE with cursor and reconnect; HTTP polling fallback | one-way event updates sufficient, standard REST commands; server re-authorize every event/session, no raw PII in fanout |
| Integrations | first-party web transport + mock WA + feature-gated official Cloud API, optional calendar + Razorpay sandbox | channel-independent; no unofficial API; verify current contract |
| Storage | private S3-compatible store (local MinIO), presigned URLs | only approved text docs/CSV; size/type scan, expiry and no public bucket |
| Observability | pino redacted logs, OpenTelemetry trace/metrics, Sentry optional configured scrub | measurable reliability/cost and correlation; no raw chat/secrets captured |
| Testing | Vitest, Supertest, Testcontainers, Playwright, axe-core, targeted k6 load | real PostgreSQL/Redis in integration; deterministic model fixtures |
| Deployment | containerized Docker; managed India region PG/Redis/object storage; reverse proxy/load balancer; choose cloud after quotes | predictable persistent worker; no worker in serverless cron; stage first, port portability |

Pin versions after checking npm peer deps and official release docs; package-lock not needed when pnpm; committed pnpm-lock. No fixed outdated model version or API version guessed. Record tested versions/ADR in implementation.

## Protocols and contracts
| Boundary | Protocol | Controls |
|---|---|---|
| browser <> edge | HTTPS TLS 1.2+ (prefer 1.3), HTTP/2/3 if edge, HSTS in prod | same-origin secured cookies, CSP, CSRF, typed JSON REST, no tokens localStorage |
| login <> IdP | OIDC 1.0 / OAuth2 auth code + PKCE S256, state nonce | exact redirects, JWKS signature issuer audience expiration, MFA claim/provider policy; rotate sessions |
| browser realtime | SSE text/event-stream; event ID + Last-Event-ID | membership+tenant scoped, short-lived connection/re-authorize, randomized reconnect, fallback polling |
| webhook <> API | HTTPS POST raw body HMAC SHA256 per provider, GET challenge for Meta verify | bounded payload, constant time compare, duplicate key, persist before ACK, IP allowlist only supplemental |
| server <> providers | HTTPS official Graph/LLM/calendar/payment APIs, bearer token per tenant where relevant | allowlisted hosts and paths, timeouts, retries only safe, token rotation, resource owner consent |
| PG | SQL parameterized, private TLS, row-level scope and transaction | scoped DB role, no superuser; migration role separate; SET LOCAL scope |
| Redis | RESP over private TLS/auth, separate env namespaces | ACL, no PII in jobs, connection pooling; no business source of truth |
| object | HTTPS signed PUT/GET with expiry | private bucket, MIME, quarantine/scan, signed content disposition; access checks |
| service tracing | W3C Trace Context / OTel | request ID from trusted edge or generated; never leak arbitrary baggage |
| API errors/json | application/json; RFC 9457 problem JSON | no stack/PII, consistent status, idempotency and optimistic concurrency |

CORS default deny, explicitly exact widget origins plus credential constraints, webhook not CORS-based auth. Do not add HTTP/3, gRPC, MQTT, Kafka, MCP, service mesh or Kubernetes just to say industry grade. MCP is unnecessary in v1; typed in-process tools are a smaller trust boundary. If future MCP, separate allowlist/identity/scopes/approval, not raw access.

## Monorepo layout
~~~text
orvex/
  apps/web/                  # Next app, marketing + workspace + embed shell
  apps/api/                  # Express HTTP adapters, auth, webhook, SSE
  apps/worker/               # dispatch, schedule, process, reconcile
  packages/contracts/        # zod DTO/event/tool schemas and generated types
  packages/domain/           # module use cases, states, policy ports
  packages/db/               # Drizzle, migrations, repositories, tx context
  packages/ai/               # prompts, adapters, classifier, eval fixtures
  packages/integrations/     # web/mock/official provider ports and adapters
  packages/ui/               # owned tokens, accessible components
  packages/config/           # validated env + flags
  packages/observability/    # logging/tracing/metrics scrub
  tests/integration/         # Testcontainers real DB/RLS and queue
  tests/e2e/                # Playwright desktop/mobile; auth realm fixtures
  tests/evals/              # synthetic multilingual/adversarial corpus
  infra/compose/            # postgres+pgvector, redis, idp, minio, mail mock
  infra/deploy/             # staging/prod templates; no live provision
  spec/                     # this pack, ADRs, traceability, runbooks
  .github/workflows/
~~~
Dependency direction: contracts -> no domain dependencies; domain pure business use-cases via repository/port interfaces; db/providers implement ports; apps compose; UI imports contracts/client only. Server-only modules not bundled into browser. No circular dependency/SQL in React. One app server API plus worker, independent process scaling.

## Transaction/outbox pattern
HTTP command: authenticate -> resolve membership/branch -> validate DTO -> transaction SET LOCAL tenant + actor -> authorize resource/expected version -> mutate with FK/unique checks -> append audit & outbox -> commit -> return typed response. Outbox dispatcher locks ready rows SKIP LOCKED in batches, enqueue deterministic job ID (hash safe chars); queue ACK then mark published. Crash between enqueue and marking may repeat; handler dedup by DB inbox_processed table. Business effects use unique logical key; no exactly-once guarantee. External network not inside DB locks. Due jobs persisted with not_before; scanner requeues overdue safely, expires stale work; lease and visibility controls. At worker execution derive tenant from stored event, verify event authenticity/local record, recheck current consent/policy/scope. Job body minimal IDs, no chat transcript. Dead-letter permanent failure with operator review. UNKNOWN external send not automatically repeated if provider provides no idempotency; reconcile or manual.

### Runtime isolation and backpressure
Separate queues ingress, agent, delivery, schedule/sync, billing/reconcile, privacy. Limit worker concurrency per tenant (initial 2 agent tasks, 1 thread lock; global 10 model tasks), rate limit per source/tenant, use DB row/advisory lock for thread transitions not Redis-only lock. Outbox publish and worker health independent. Model time budget 12s, at most 2 model calls and 3 read tools plus 1 approved write proposal/turn; no runaway loops. External transient failure backoff jitter 1s/5s/30s/2m max 5 attempts where safe; 429 respect Retry-After; nonretry 400/403 policy/deactivated. Circuit breaker trip after repeated failures, open 60s, half-open probe, staff fallback. Separate provider rate keys from client rate limits. Quiet hours checked on send and schedule. Queues lag exposes oldest age, route to manual if agent deadline. Reconnect SSE event IDs from safe event cursor; if gap, instruct refetch.

## Environments and config contract
Local with fixture providers/no network; staging with synthetic data and sandboxes; prod distinct project/account/secrets/db/bucket/queue and approved regions. Required variables: NODE_ENV, PUBLIC_BASE_URL, API_INTERNAL_URL, DATABASE_URL (app scoped), MIGRATION_DATABASE_URL (CI only), REDIS_URL, OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET, OIDC_REDIRECT_URI, SESSION_SECRET/KEY_REFERENCE, CSRF_SECRET, ENCRYPTION_KEY_REFERENCE, STORAGE_ENDPOINT/BUCKET, LOG_LEVEL, OTEL_EXPORTER_ENDPOINT, AGENT_MODE_DEFAULT=OFF, LLM_PROVIDER=mock, LLM_MODEL, LLM_TIMEOUT_MS, FEATURE_WHATSAPP_LIVE=false, FEATURE_BILLING_LIVE=false, FEATURE_CALENDAR_LIVE=false, WEB_WIDGET_ALLOWED_ORIGINS. Per-tenant provider creds encrypted DB/KMS, not a global token. Fail startup in production if mock mode is misrepresented or insecure secrets/URLs, require explicit configuration for live flags; can intentionally run demo-only staging with label.

## ADR triggers
Scale/replace components only on observed metrics: outbox/backlog exceeds SLA at measured concurrency; query plans/index evidence; separate provider outage blast radius; audit/security needs. RLS and domain invariants never removed for speed. Keep server deploy independent from frontend but same release compatibility, additive contract changes followed by migration. Document decisions in sources/ADR.
