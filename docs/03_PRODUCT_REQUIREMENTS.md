# 03 — Product requirements (PRD)

Product: ORVEX Admissions OS, multi-tenant B2B platform for adult IT/professional institutes. Success is controlled conversion workflow, not AI reply volume. Public acquisition site, authenticated workspace, first-party embed and secure public booking link. P0 = pilot baseline; P1 = after baseline; G = external go-live permission; P2 = deferred. IDs drive traceability/tests.

## Personas and permission scope
| Role | Job | Scope |
|---|---|---|
| Owner | billing, agent policy, metrics, staff, export | organization; privileged MFA |
| Manager | branches, counsellors, catalogue publish if delegated, tasks, approvals | assigned branch/org |
| Counsellor | conversations, leads, booking, attendance, follow-up, fee draft | assigned branches and own/all by capability |
| Finance | reconcile verified receipts and manual corrections; refunds only with approval | assigned branches |
| Viewer | read permitted aggregate metrics | assigned branches, no message sends or PII export |
| Platform operator | health, subscription support, tenant support requests | no tenant PII by default; audited time-bound break-glass |
| Adult prospect | get accurate facts, consent, book, human/opt-out | own secure visitor session/link |
| Agent principal | limited typed actions | server-bound tenant, branch, lead, turn; never admin |

Owner transfer explicit. Roles plus capability keys and branch/assignment checks. Staff cannot promote themselves. No cross-tenant access by guessing IDs.

## Requirements and acceptance

| ID | Pri | Requirement | Acceptance |
|---|---|---|---|
| FR-01 | P0 | Verified sign-in, invite, session, workspace switch/setup | unauthorized blocked server-side; switch clears cache; invite expires/single-use |
| FR-02 | P0 | Profile, IST timezone, business hours, team/branch, invite/revoke/archive | validated, audit, revocation promptly effective |
| FR-03 | P0 | Courses, exact approved price, duration, language, mode, prerequisites, permitted claims, cancellation policy, batches | draft vs published; facts versioned; expiry and capacity visible |
| FR-04 | P0 | Create contact+lead from widget/manual/import; merge safe duplicates; search/filter | E.164 normalized, optional email; dedupe per tenant; multiple course leads allowed |
| FR-05 | P0 | Pipeline list/board, detail, owner, state transitions, next actions, notes/history | server validates transition/version; 409 stale; keyboard alternative to drag |
| FR-06 | P0 | Unified inbox, unread, transcript, assignment, draft/reply, internal notes | chronological real persisted status; note never sent; takeover persisted |
| FR-07 | P0 | Widget on allowlisted website, privacy/disclosure, adult eligibility, human option/opt-out | mobile, scoped expiring token, reconnect and abuse handling |
| FR-08 | P0 | Demo sessions, seat hold, confirm/reschedule/cancel/attendance | atomic capacity; explicit confirmation; staff verifies no-show; audit |
| FR-09 | P0 | Next-action task, due/overdue, owner, escalation | dedup; task completion reason; opt-out stops outbound |
| FR-10 | P0 | Agent modes OFF/DRAFT/GUARDED/HUMAN, kill switches, approvals | all effects rechecked; pause cancels pending automatic sends |
| FR-11 | P0 | AI structured intent/draft with approved facts, typed tool calls, deterministic mock | exact facts; unknown escalates; no unauthorized mutation; local tests without keys |
| FR-12 | P0 | Audit actor/scope/object/action/result/request | append-only app role; redact; permitted inspection |
| FR-13 | P0 | Overview metrics: unique leads, reply time, booked/attended, outcomes, usage health | denominators/freshness/filter; empty not fake; drill down |
| FR-14 | P0 | Separate consent/purpose/channel, opt-out, rights/export/delete request | immediate suppression, identity check, retention/legal hold and audit |
| FR-15 | P1 | CSV import/export preview, mappings, errors, dedup, commit/rollback | permission, source, formula escaping; no implicit consent |
| FR-16 | P1 | Admission application and enrolment evidence, receipts, reconciliation | integer paise; verified receipts; no double attribution; manual finance approval |
| FR-17 | P1/G | Official WhatsApp connector, template/channel health | signed events, mock parity, verified eligibility; live off by default |
| FR-18 | P1/G | SaaS subscription tiers/entitlements, usage, Razorpay test checkout | verified event/reconcile; no card storage; grace/read-only/export |
| FR-19 | P1/G | Optional Google Calendar mirror + busy cache | OAuth, sync health, conflicts; local DB booking lock |
| FR-20 | P1 | Approved FAQ/text sources, retrieval/version review | draft until publish; tenant separation; untrusted text |
| FR-21 | P1 | Fixed workflow recipe settings/templates | consent/approval/schedule, provider status, audit |
| FR-22 | P1 | Reports, attributed receipts, CSV, date/branch/source | no causality claims; refund-aware, reconcile |
| FR-23 | P0 | Public home/product/solution/security/pricing/demo/contact/legal | actual nav/forms; invite-only honest; no fake claims |
| FR-24 | P0 | Platform ops masked health, queue lag, flags, incident/support requests | separate privilege + audit, no default PII access |
| FR-25 | P1 | Agent evaluation revision, actions, cost, takeover reason | show measured test dataset/date, no fake confidence |

P2: voice calls/speech, SMS/Instagram, SaaS for schools/minors/medical, full LMS, lending/installments, unrestricted campaigns, custom workflow drag/drop, native app, public partner APIs, enterprise SAML, multi-agent swarms, multi-vertical switch. Only add via ADR/evidence.

## Primary journeys

1. Owner verified sign-in -> create institute (adult focus, timezone) -> first branch/business hours -> courses and valid price/batch -> publish -> staff invite -> OFF -> run synthetic inquiry -> review -> DRAFT -> guarded allowlist only after test sign-off.
2. Adult prospect widget -> privacy notice and bot identity -> age eligibility and consent as necessary -> choose language/course -> fee from exact catalogue -> asks demo -> chooses explicit slot -> reserve/confirm -> secure confirmation -> receive reminder if allowed -> staff marks attendance -> permitted next task.
3. Counsellor selects lead in inbox -> reads timeline and facts -> takes over -> types reply -> server checks permission/window/consent -> status or blocked reason -> records stage/outcome and next task -> explicit release to draft.
4. Finance confirms fee from authoritative evidence -> event ledger -> manager confirms enrolment only if criteria met -> analytics linked and refund-aware. Separate payment and admissions.
5. Owner sees response/conversions and overdue tasks -> click metric into filtered lead list -> export if authorized -> pause automation. Outstanding remotely accepted messages cannot be recalled; pending jobs stop.
6. Visitor opts out e.g. STOP, band karo, mat bhejo, नको पाठवू -> suppress outreach even if queued -> minimal confirmation only if permitted -> rights request path; no inferred resubscribe.

## Routes
Public: /, /product, /solutions/training-institutes, /security, /pricing, /demo, /contact, /privacy, /terms, /sign-in, /invite/[token], /book/[token], widget embed. Preview/invite only until agreements final; no fake signups.
Workspace: /app/[org]/overview, /inbox, /leads, /leads/[id], /calendar, /tasks, /catalogue, /catalogue/[id], /admissions, /payments, /knowledge, /automations, /approvals, /agent-control, /reports, /audit, /settings/{profile,branches,team,channels,templates,privacy,billing,usage}; /onboarding. Ops /ops/{overview,tenants,incidents,queues,flags}. Slug server resolved from membership; UUID immutable domain IDs. Hide deferred or unauthorized screens, no dead links.

## Non-functional targets (verify, not SLA claims)
- Internal 99.5% availability/month; dependency availability separate. Durable webhook ACK p95 <500ms; p95 internal reads <500ms/writes <800ms excluding provider; AI draft aim <10s p95, 12s deadline and handoff. Test on stated hardware.
- Mobile LCP p75 ≤2.5s, INP ≤200ms target; WCAG 2.2 AA target. Low-bandwidth UX with no persistent offline PII.
- Pilot workload benchmark: 20 tenants × 5 staff, 10 inbound events/s burst, 100 widget sessions, 100k synthetic messages/leads combined. Scale observed bottlenecks; no claim of capacity without benchmark.
- No lost acknowledged inbound events, replay durable outbox; RPO ≤24h pilot backups (PITR ≤15min commercial target), RTO ≤4h drill.
- en-IN UI default; essential Hindi/Marathi localization, Romanized mixed-language input. UTC storage, IST display; INR paise; absolute date visible, names not auto-transliterated.
- ASVS level 2 verification target (not certification); no known unresolved critical/high risks before launch.

## Definition of ready
Each P0 story implementation/test/evidence, P1 gated/deferred explicitly; blocked external integration has simulator/manual fallback. No synthetic metrics presented as live. Production blocked until docs/09,12,13 verification.
