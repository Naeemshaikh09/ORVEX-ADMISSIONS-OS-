# 09 — Security, privacy and India compliance-by-design

This is an engineering control plan, not legal advice, certification or a declaration of compliance. Before real customers, engage qualified Indian counsel/CA/security reviewer for entity, contracts, taxes, DPDP roles/notices, messaging eligibility and incident duties. Laws/provider terms change; date and approve reviews.

## Data map and roles

Institute controls prospect/admission purposes and data; ORVEX likely processes on documented instructions for SaaS, while ORVEX is independently responsible for account/security/billing data. Confirm contracts. Subprocessors: hosting/DB/storage, OIDC, LLM provider, error/observability, official messaging provider/Meta, email, payment provider—list purpose, location, retention, contract and change notice. Do not use business messaging data to train/general-improve models; WhatsApp terms specifically restrict AI-provider use and training of business data. No sale/ad targeting. Tenant owns/exportable operational records; ORVEX keeps necessary security/billing records per policy.

Data classes: PUBLIC (published course facts); INTERNAL (tasks/config); PERSONAL (name/contact/messages); SENSITIVE-HIGH (payment evidence, auth/session, support exports—minimize); SECRETS (tokens/keys). No Aadhaar, PAN, card data, health/biometrics, caste/religion, passwords, student resumes/marks in v1. Adult-only; unknown/suspected minor flow limits collection and routes staff, purge if not required. Never infer protected characteristics.

## Threat model (STRIDE-style)

| Threat | Control and verification |
|---|---|
| Account takeover/session theft | OIDC PKCE/state/nonce, verified issuer/audience, MFA for owner/finance/ops, Secure HttpOnly host cookie, rotation/revocation, re-auth critical actions, login alerts, no token localStorage |
| Tenant/branch IDOR | server membership resolution, capability+branch predicates, RLS FORCE, composite FKs, scoped storage keys/SSE/cache, cross-tenant integration/e2e/property tests |
| Webhook spoof/replay | raw HMAC constant-time, account mapping, event dedup, size/time/provider checks, durable inbox; IP optional only |
| CSRF/CORS/XSS | same-site cookie + CSRF token and Origin, exact CORS, React escaping/plain text, sanitize permitted rich text, CSP nonce, Trusted Types research, no dangerous HTML |
| SSRF/file attack | no arbitrary fetch; allowlisted provider hosts; signed direct upload to quarantine, magic/MIME/size, malware scan, isolated parsing, no macros/scripts/public bucket |
| SQL/command injection | parameterized ORM/SQL, schema validation, no shell from user/model, least DB roles, SAST/DAST tests |
| Prompt injection/excessive agent | untrusted-data boundaries, typed tools, policy/domain recheck, no arbitrary network/data tools, approvals, eval/red-team/kill switch |
| PII leakage in logs/errors/model | structured allowlist logging, redaction tests, safe IDs/hashes, no raw body/prompt, provider data-control contract, support access audit |
| Queue replay/duplicate effect | outbox/inbox dedup, idempotency and consent/thread epoch, payload hash, external unknown reconciliation |
| Booking/payment race | DB locks/exclusion/unique constraints, integer money, signed server events, provider fetch/reconcile; concurrency tests |
| Insider/support misuse | least privilege, no default tenant content, time-bound owner-approved support grants, MFA, audit alert, access review |
| Supply chain/build compromise | lockfile, reviewed dependencies, SBOM, provenance/signing where available, secret scan, SCA, minimal base image/non-root/read-only, patch SLA |
| Backup/export exposure | encryption, isolated backups, restore access, signed short links, password not sent same channel if archives, export audit and expiry |
| Abuse/spam/cost | consent/category/window gate, opt-out, per-tenant/IP/session limits, hard spending caps, anomaly alerts, no bulk P0 |

## Authorization

Capabilities: `org.manage`, `team.manage`, `branch.manage`, `catalogue.write/publish`, `lead.read/write/assign/merge`, `inbox.read/send/takeover`, `booking.manage/attendance`, `admission.review/enroll`, `finance.report/verify/refund`, `agent.manage/approve`, `privacy.manage`, `report.read/export`, `audit.read`, `billing.manage`, `channel.manage`. Each request requires role capability AND branch/record predicate; owner high privileges but privacy/financial critical actions re-auth/MFA, separation of duties for refund and manual payment verification when team size permits. Agent principal has separate narrow scope. Platform ops cannot impersonate users; support grant requested/approved, reason, scope, max 60 minutes, view watermark, no export by default, revoked automatically.

## Privacy lifecycle

- Notice before collection: identity/contact, purposes, categories, retention, sharing/processors, rights/grievance contact, withdrawal effects; English/Hindi/Marathi reviewed translations, version stored. Concise widget notice links full notice. AI disclosure and human route. Consent not bundled; marketing blank/off. Service may use applicable lawful basis decided by counsel, but product still records expectation/permission required by WhatsApp.
- Minimize: anonymous widget may ask question before contact; collect phone/email only for requested booking/follow-up; no forced marketing. Use current facts and store necessary transcript. Define transcript retention with client and counsel; proposed default 180 days after lead closes, inactive lead contact 12 months, customer-configurable within legal constraints; raw webhook 7 days, failed upload 24h, exports 24h, audit/security logs at least required operational/legal period (CERT-In directions may require 180-day ICT logs; confirm applicability), billing/tax per law. These are proposed, not legal conclusions.
- Rights: intake, verify requester without overcollection, locate tenant data, export portable JSON/CSV + readable transcript, rectify authoritative fields, erase/anonymize where no hold, notify processor tasks, record completion. Erasure removes/deidentifies content and keys; immutable financial/security records retain minimum lawful fields under legal hold. Backups age out by retention; no immediate selective backup mutation promised. Prevent reintroduction on restore using deletion tombstones re-applied. Tenant exit export then purge schedule with proof.
- Encryption: TLS, managed disk/object backup encryption; envelope encrypt contact values/provider tokens with KMS, tenant/data key rotation; password/secrets hashing appropriate. Search hashes HMAC with rotated secret; migration supports dual hash versions. Separate production/staging keys; synthetic stage data. No secrets in client source.
- India DPDP Act/Rules commenced in phases from 13 Nov 2025, with major provisions/rules after one and eighteen months. Build controls early but maintain a legal applicability/commencement register, do not write “DPDP certified.” Official Gazette references in sources.

## WhatsApp and marketing gate

Use only official platform/app capability and current allowed provider relationship. Meta native Business AI already handles basic replies/lead/booking in India; differentiation does not override terms. WhatsApp Business Solution Terms restrict AI providers when AI is primary functionality in specified use and restrict training on Business Solution Data. Legal/platform review must decide whether ORVEX product/integration is permitted; if uncertain keep live connector disabled and sell CRM/web workflow. Never proxy through personal WhatsApp, browser automation or customer-owned token to evade terms.

Before activation per business: verified business/account/phone ownership; current terms archived/reviewed; DPA/authorization; approved display/profile; correct opt-in evidence; approved templates and category; payment method/rate disclosure; human escalation; quality/limits dashboard; support and disconnect; data-transfer/subprocessor disclosure. Inside 24-hour window policy and outside approved template rules enforced based on current official documentation, not hardcoded forever. Pricing as-of date and provider/BSP/tax disclosed. Opt-out immediate. Marketing category disabled v1. No contact upload without proof/source. Test number sandbox first.

## Security headers and app controls

Production `Content-Security-Policy` default-src self; script nonce/self, object-src none, base-uri none, frame-ancestors none (embed route has exact customer ancestor policy), connect/img/font strict allowlists; HSTS includeSubDomains when domain ready; Referrer-Policy strict-origin-when-cross-origin; Permissions-Policy disable camera/mic/geolocation unless explicit later; X-Content-Type-Options nosniff; CORP/COOP as compatible. Embed served separate origin/subdomain to isolate CSP/cookies, no third-party cookies; use postMessage strict origin/schema only for resize, not PII/auth. Sensitive pages `Cache-Control: no-store`; CDN only public immutable assets.

Password not implemented locally; if emergency local auth ever added, separate ADR and Argon2id/MFA/reset enumeration controls. Session idle 30 min privileged/8h normal, absolute 12h pilot, rotate on privilege/auth; configurable and usability test. Invite 48h default, public booking link to session + 24/48h context, export 15 min download. Avoid exposing whether email/org exists. API payload/body/array depth limits. Audit all permission changes, exports, support access, policy, credential/channel, consent and money.

## Incident response

Severity: SEV0 cross-tenant/credential/payment compromise; SEV1 active exploit/data exposure/critical messaging; SEV2 degraded workflows/provider/queue; SEV3 minor. Detection -> incident lead -> contain flags/credentials/channel -> preserve time-synced evidence -> assess notification obligations -> communicate facts -> recover/restore -> postmortem. CERT-In directions require specified incidents reported within six hours of noticing/being informed and ICT logs retained 180 days for covered entities; verify current scope/contact with counsel and maintain India point of contact. Do not delay external duty for perfect root cause. Run tabletop pre-pilot: stolen Meta token, cross-tenant result, mass send queue, lost DB, payment spoof, prompt injection. Emergency stop is tested monthly during pilot. Status page never leaks tenant/incident PII.

## Launch security gate

Threat model reviewed; data inventory/retention/subprocessors complete; privacy/terms/DPA approved; all access/RLS/CSRF/webhook/idempotency tests pass; external penetration test or scoped independent review before commercial scale; dependency/container/secret scans no unresolved critical/high; backups/restores; MFA/owner recovery; channel terms; incident on-call and legal contact; deletion/export drill; model red-team; operational support. Document accepted residual risk owner/date/expiry. No badge/claim of ISO/SOC/DPDP/OWASP compliance without audit/certification.

