# 10 — Integration specifications

All integrations implement ports and have mock adapters. Live side effects are off by default. A provider's dashboard screenshot or client callback is never authoritative; server event, API reconciliation and local domain checks are required. Credentials belong to the client/provider account where possible, are encrypted and revocable. UI shows health, last sync, account identity, permissions and failure action.

## Channel interface

```ts
interface MessagingTransport {
  verifyInbound(raw: Uint8Array, headers: Headers): VerifiedProviderEvent;
  normalize(event: VerifiedProviderEvent): NormalizedMessageEvent[];
  submit(intent: ApprovedSendIntent): Promise<{state:"ACCEPTED"|"UNKNOWN"; externalId?:string}>;
  getHealth(channelId: string): Promise<ChannelHealth>;
}
```

Adapters: `WebWidgetTransport`, `MockWhatsAppTransport`, and feature-gated `OfficialWhatsAppTransport`. Provider cannot receive arbitrary tool output; only an approved send intent. Mock supports inbound, delivery/status delays, duplicates, out-of-order status, 429, timeout/unknown, invalid signature and disabled account.

### First-party web widget (P0)

- Script loaded from isolated widget domain with public site key only. Parent passes branch/course hint through validated initialization. Exact Origin allowlist; script creates iframe on separate origin, no parent DOM access. Strict postMessage only resize/open/close with source+origin+schema validation.
- Anonymous short session, HttpOnly first-party widget cookie where possible and token in memory. Do not localStorage transcript/PII. Resume link/token optional, short expiry. Rate/abuse controls and accessible fallback contact form.
- Public flow provides automation disclosure, privacy notice version, human request, adult eligibility and opt-out. Ask minimum data. Uploaded files disabled v1. Web transport permits immediate response within session; future outreach requires explicit channel contact/permission and appropriate transport.
- Embed generator gives code snippet and health check; no customer secret. CSP docs for client site, no trackers. Customer branding limited to logo/color/name and reviewed contrast; ORVEX/automated disclosure retained.

### WhatsApp official adapter (P1/G)

Eligibility review is a release blocker, because current terms restrict certain AI-provider use. Only official Cloud API/BSP route and documented coexistence if current account supports it. Do not assume every existing number can onboard or history will sync; display preflight and instructions verified against current docs.

Onboarding state: NOT_CONNECTED -> VERIFYING -> CONNECTED_TEST -> TEMPLATES_PENDING -> READY; SUSPENDED/REVOKED/ERROR. Business owner completes provider OAuth/embedded signup; bind returned business/phone/account IDs to org only after verified callback state, exact redirect and server token exchange. Encrypt long-lived token; least scopes; health probe; disconnect/revoke. Never request password/OTP through ORVEX.

Inbound: verify Meta signature raw body; map phone-number/account ID; durable dedup; normalize text and interactive replies. Reject unsupported media with safe staff task; no media download v1 unless separate scan design. Status events out-of-order. Provider message ID uniqueness scoped account. Outbound uses current Graph/API version configured and expiry alerted; text/template/interactive payload strictly generated. Store template language/category/status/revision, sync from provider; outside permitted window require approved template. Message category decided by provider policy/review, never relabel marketing as utility. Before send: connected/quality, current terms flag, consent/purpose, thread window, template approval/variables, quiet time, epoch, cap and cost reservation. Human escalation path always.

Reported historical India inputs as of 1 Oct 2026: service above first 1,000 eligible/month/number ₹0.115, utility/auth ₹0.115, marketing ₹0.8631 before possible tax/BSP fees. Do not hardcode billing. Rate-card table has source/effective date/provider/account/currency/category/unit/rate/tax treatment; update by authorized operator, show estimate and reconcile actual invoice. Messages from click-to-WhatsApp/free windows depend on current rules/account. If live eligibility is not approved, UI says unavailable and uses web/manual workflow; no policy workaround.

## Calendar

Local demo session/bookings are source of truth. Google Calendar optional mirror, not capacity lock.

- OAuth authorization-code per organization/resource owner; scopes minimal calendar events/read availability as needed, token encrypted, revocation and account displayed. No global personal developer token. Use provider test project in staging.
- On session creation/booking, outbox creates/updates event with deterministic private extended property for local booking ID and local version. Keep provider event ID/etag/sync state. Reconcile incremental sync token and full resync on invalid token; webhooks where supported are hints, then fetch.
- Before offering slots, local resource schedule authoritative and cached external busy data fresh within configured 5 minutes; if calendar unhealthy, either block automated booking or require staff approval, never claim free. Server transaction still prevents local double booking. External conflicting event after booking -> conflict alert/manual resolution, no silent cancel.
- Calendar event contains minimal learner data (e.g. first name/lead reference, not full chat/payment) based on customer agreement. Explicit timezone. Google supports FreeBusy queries and incremental sync; implementation must use current official docs.

## Razorpay/payment

Two independent purposes: ORVEX SaaS subscription (ORVEX merchant) and optional institute tuition (institute-owned merchant/connected architecture only after legal/product review). Never mix merchant credentials, ledgers, statements or webhooks. P0 has no live collection; P1 supports Razorpay test for SaaS subscription. Tuition v1 may record manually verified receipts.

- Server creates hosted checkout/subscription/order; frontend receives short checkout fields, never secret. Amount/plan comes from server versioned plan, not client. Callback is UX only; server marks paid only after verified webhook/fetch.
- Raw body `X-Razorpay-Signature` validation and `x-razorpay-event-id` dedup as documented; keep provider IDs, event time and state history. Reconcile scheduled fetch for pending/unknown. Out-of-order events handled. Refund creates proposal and authorized server workflow; AI cannot create/approve. No card/UPI credentials in ORVEX.
- GST invoice/tax wording/proration/refund policy reviewed by CA/legal before launch. Until then show payment receipt from provider and software invoice draft only; no invented GSTIN/tax. Failed/grace entitlements follow subscription state; data export retained.

## Email

Transactional only initially: invitations, security alerts, export link, billing notices. Provider adapter/mocked mailbox. SPF/DKIM/DMARC on sending domain, verified From/Reply-To, no sensitive transcript, signed expiring link. Template version/locale; bounce/complaint suppression. Marketing email excluded v1. User notification preferences cannot disable essential security/transaction events but purpose clear.

## CSV import/export

Upload private signed URL -> quarantine -> magic/MIME/size/malware check -> UTF-8/known encoding -> parse safely. Preview first 100 rows, mapping, invalid rows and duplicate suggestions. Supported import: contacts/leads, course/batch, bookings with exact templates. Phone/email normalization, dates require specified timezone/format, never infer consent. Commit idempotent in batches with row result; rollback only records created by batch and not subsequently changed; otherwise correction report. Escape leading `=,+,-,@,tab,CR` in exported CSV to prevent formula injection; UTF-8 BOM optional for Excel; quote fields. Export applies current scope/filters and audit; file encrypted at rest, signed 15-minute link, deleted target 24h.

## Object storage and documents

Private bucket prefixes environment/org/random ID, no filename path. Signed PUT content length/type, quarantine; scanner, parser limits (pages, decompression, time), content disposition attachment. Approved types PDF/TXT/DOCX and CSV; no images/macros/ZIP initially. Extracted text sanitized and draft; human validates before publish. Original retention controlled and never public. Do not fetch arbitrary URL or Google Drive in v1. If scan unavailable fail closed.

## Provider failure matrix

| Failure | System behavior |
|---|---|
| auth revoked/403 | disable channel, cancel unsent, owner alert, manual/web fallback; no blind retry |
| 429 | respect retry-after + tenant queue; show delayed, cost reservation retained/expiry |
| 5xx/timeout before known result | bounded retry when idempotent; for message unknown reconcile/provider ID or manual, no duplicate |
| invalid template/category | block, staff task, no fallback free text outside allowed window |
| webhook duplicate/out of order | inbox dedup, monotonic projection, preserve history |
| calendar stale | stop automated slot promise or staff approval; local existing booking remains |
| model unavailable | manual inbox/deterministic menu; no invented reply |
| payment event mismatch | hold entitlement/payment state pending, finance reconciliation and alert |
| cost cap | block automated side effect, manual remains; explicit owner top-up |

Every adapter has contract tests using recorded synthetic fixtures approved by provider terms; never commit real payload/credentials.

