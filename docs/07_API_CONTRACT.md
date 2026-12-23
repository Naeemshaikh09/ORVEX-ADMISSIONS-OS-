# 07 — API and event contract

## Conventions

Base `/api/v1`; JSON UTF-8; IDs UUID; time ISO-8601 UTC; money integer paise encoded as decimal string; locale BCP-47; phone E.164 when valid. Authenticated tenant routes include org slug only for navigation: server derives immutable org ID from active membership. Every command accepts `Idempotency-Key`; versioned mutation accepts `If-Match: \"<version>\"`. Cursor pagination: `?limit=50&after=<opaque-signed-cursor>`, maximum 100. Never expose sequential IDs, stack traces, provider credentials or cross-tenant existence.

Success envelope only when metadata is useful: `{ data, meta: { requestId, nextCursor? } }`. Commands normally return resource and `ETag`. Errors use `application/problem+json`: `type`, `title`, `status`, `detail` safe for user, `instance`, `requestId`, `code`, `errors[]` with field/path and safe message. Important codes: `AUTH_REQUIRED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_FAILED`, `VERSION_CONFLICT`, `IDEMPOTENCY_CONFLICT`, `CAPACITY_UNAVAILABLE`, `CONSENT_REQUIRED`, `CHANNEL_WINDOW_CLOSED`, `TEMPLATE_UNAVAILABLE`, `AGENT_PAUSED`, `USAGE_LIMIT`, `PROVIDER_UNKNOWN`, `RATE_LIMITED`.

## Authentication and public boundaries

- `GET /auth/login`, `/auth/callback`, `POST /auth/logout`, `GET /auth/session`. OIDC authorization-code + PKCE/state/nonce. Server session in `__Host-` Secure HttpOnly SameSite=Lax cookie. Mutating browser requests require Origin/Referer allowlist plus synchronizer CSRF token; API clients later use dedicated OAuth scope, not session cookie.
- `POST /public/widget/sessions`: signed site key + Origin allowlist + rate/abuse check -> short-lived anonymous session token restricted to org/branch/widget. It cannot call staff endpoints. `POST /public/widget/messages`, `GET /public/widget/events`, `POST /public/bookings/holds`, `/confirm`, `/cancel`. Secure public tokens are hashed, single-purpose, expiry, revocable and do not contain PII.
- Provider callbacks: `/webhooks/meta`, `/webhooks/razorpay`, `/webhooks/calendar`; raw body verified before parsing; challenge endpoint only exact verify token. Return fast after durable inbox insert. No shared webhook secret between tenants/environments.

## Core endpoint inventory

| Method/path | Permission | Request / result / invariant |
|---|---|---|
| GET `/orgs` | signed-in | memberships only; no org ID supplied |
| POST `/orgs` | feature-gated new owner | setup draft; adult-only attestation; starter branch; no channel activation |
| GET/PATCH `/orgs/:slug` | org.read/org.manage | allowed profile fields, version; cannot transfer ownership |
| POST `/orgs/:slug/owner-transfer` | owner + MFA/re-auth | target active member; confirm second step; cannot leave zero owner |
| GET/POST `/branches` | branch.read/manage | branch scoped; validated IANA timezone/hours |
| GET/POST/PATCH `/members`, `/invitations` | team.manage | branch role scope; revoke immediately; no privilege above actor |
| GET/POST `/catalogue/courses` | catalogue.read/write | draft only initially |
| POST `/courses/:id/publish` | catalogue.publish | approval/version; immutable version snapshot |
| GET/POST `/batches`, `/demo-sessions` | catalogue/booking.manage | time/capacity/resource checks |
| GET/POST `/contacts`, `/leads` | lead.read/write | consent source not inferred; duplicate candidates returned |
| GET `/leads`, `/leads/:id` | scoped lead.read | filters, cursor, timeline; assignment rules |
| POST `/leads/:id/transition` | lead.transition | `{to,reason,expectedVersion}`; domain state only |
| POST `/leads/:id/assign` | lead.assign | actor branch scope, optimistic version |
| POST `/leads/:id/merge` | lead.merge | preview, manager approval, same contact/course logic, reversible metadata |
| GET `/conversations`, `/:id/messages` | inbox.read | cursor chronological; internal notes separately typed |
| POST `/conversations/:id/replies` | message.send | client command ID, expected epoch, purpose; creates send intent after policy |
| POST `/conversations/:id/notes` | note.write | internal only, never provider adapter |
| POST `/conversations/:id/takeover` and `/release` | inbox.takeover | epoch increment; release explicit target mode |
| POST `/bookings/holds` | booking.write | session/lead; transaction; expiry returned |
| POST `/bookings/:id/confirm` | booking.write | active hold/customer evidence; idempotent |
| POST `/bookings/:id/reschedule` | booking.write | target session; atomic old/new |
| POST `/bookings/:id/cancel`, `/attendance` | booking.write/attendance | reason/evidence and allowed time |
| GET/POST/PATCH `/tasks` | task.read/write | command endpoints complete/snooze/cancel, no arbitrary status patch |
| GET/POST `/applications`; POST `/:id/transition` | admission permissions | human review, versioned |
| GET/POST `/payment-obligations`; POST `/payments/manual-report`; POST `/:id/verify` | finance scoped | manual report != verified; no card data |
| GET/POST `/consents`; POST `/contacts/:id/opt-out` | privacy/manage or public scope | evidence/notice; suppression immediate |
| GET/POST `/privacy-requests` | privacy.manage/subject token | identity verification and export/deletion state |
| GET/POST `/knowledge`; POST `/:id/publish` | knowledge permissions | file scan/review/expiry; no raw URL fetch |
| GET/PATCH `/agent-policy`; POST `/agent-policy/publish` | agent.manage | allowlist/mode/caps, versioned |
| POST `/agent/evaluate`; GET `/agent/runs/:id` | agent.test/audit.read | synthetic/private test; no hidden reasoning |
| GET/POST `/approvals`; POST `/:id/approve|reject` | approval appropriate role | re-auth for critical; execution rechecks |
| GET `/reports/*`, `/usage`, `/audit` | report/audit permissions | branch/filter, freshness, export audit |
| POST `/imports/preview|commit|rollback`; GET `/:id` | import permission | staged file, validation; no implicit consent |
| GET/POST `/channels` and `/templates/sync` | channel.manage | credentials via secure onboarding; state only |
| GET `/billing`; POST `/billing/checkout-session` | billing.manage | sandbox/live flag; hosted checkout URL, server confirmation |
| GET `/events` | org read | SSE tenant-filtered non-PII event summaries; cursor/re-auth |

## Representative DTOs

```ts
type CreateLead = {
  branchId: string;
  contact: { displayName?: string; phone?: string; email?: string; adultStatus?: "CONFIRMED_ADULT"|"UNKNOWN" };
  interest: { courseId?: string; freeText?: string };
  source: "WEB_WIDGET"|"MANUAL"|"CSV"|"WHATSAPP";
  consentEvidence?: { purpose: "SERVICE_RESPONSE"|"BOOKING_UPDATE"; noticeVersion: string; capturedAt: string };
};
type SendReply = {
  body: string; locale: string; purpose: "SERVICE_RESPONSE"|"BOOKING_UPDATE";
  clientCommandId: string; expectedThreadEpoch: number;
  templateId?: string;
};
type HoldBooking = { leadId: string; sessionId: string; expectedSessionVersion: number };
type AgentProposal = {
  schemaVersion: 1; intent: string; locale: string; draft?: string;
  citations: Array<{ kind:"COURSE_VERSION"|"KNOWLEDGE_CHUNK"; id:string; revision:number }>;
  proposedAction?: { tool:string; args:unknown; risk:"READ"|"REVERSIBLE_WRITE"|"EXTERNAL_EFFECT" };
  confidenceBand: "HIGH"|"MEDIUM"|"LOW"; reasonCode: string;
};
```

`confidenceBand` is routing metadata from calibrated evaluation, never displayed as factual probability. Zod rejects unknown keys for tool/action DTO. Body max sizes: normal JSON 256KB; message text 4,096 Unicode codepoints but provider-specific lower bound enforced; notes 10k; CSV/document uploads via signed storage max 10MB pilot, only CSV/PDF/TXT/DOCX if scanner/parser approved, PDFs no active content. Do not accept HTML in message/knowledge without sanitization; render plain text.

## Idempotency, concurrency and rate limiting

Idempotency record is scoped org+actor+route+key and hashes canonical validated request. Same key/same hash returns saved safe result; same key/different hash -> 409. Hold/booking/payment/send additionally have domain unique keys. `If-Match` stale -> 409 with current version and safe changed fields, never blind overwrite. Public booking token binds lead/session/epoch.

Starting limits, configurable and measured: authenticated reads 120/min/user, commands 30/min/user, login 10/15min/IP+identity, widget session 10/hour/IP and messages 30/5min/session + org cap, exports 3/hour/org, AI 20/min/org with daily spend cap, webhook byte/event limits but provider retry tolerance. Use edge+server+tenant limits, trusted proxy chain; do not block solely on shared Indian carrier IP. Return 429 Retry-After. CAPTCHA only after risk, accessible fallback.

## Event registry

Names past tense, versioned schema: `lead.created.v1`, `lead.transitioned.v1`, `conversation.message_received.v1`, `conversation.takeover_started.v1`, `consent.revoked.v1`, `booking.held|confirmed|rescheduled|cancelled|attendance_recorded.v1`, `task.due.v1`, `admission.enrolled.v1`, `payment.verified|refund_confirmed.v1`, `agent.proposal_created|blocked.v1`, `send_intent.created|blocked|submitted|unknown.v1`, `channel.status_changed.v1`, `subscription.status_changed.v1`. Payload contains IDs, enum/revision/time and minimal values; no raw body/contact. Consumers declare compatible versions; unknown version dead-letter and alert, never partially assume. Generate JSON Schemas and fixture examples from source.

## Webhook algorithm

1. Resolve provider account/phone to channel using restricted routing lookup; verify signature over raw bytes, timestamp/replay rule where provider supports; reject unknown before PII parsing.
2. Compute provider event key from authoritative event/message/status identifiers, never payload timestamp alone; insert encrypted/minimal inbox `ON CONFLICT DO NOTHING`; ACK duplicate.
3. Worker normalizes to internal event, validates known schema/account, obtains org-scoped transaction, dedup, applies monotonic state/projector, outbox/audit. Provider retries do not repeat effects.
4. Invalid/permanent event -> quarantined with reason, redacted ops alert; transient -> retry. Raw payload short retention/access restricted. Razorpay validates `X-Razorpay-Signature` on raw body and dedup event ID; payment outcome reconciled via provider fetch when needed. Never trust callback/query/client success.

OpenAPI generated from Zod and checked in as `openapi.json`; CI diff requires version/ADR for breaking changes. Contract tests run against mock adapters and stage sandbox.

