# 04 — Domain workflows and state machines

## Vocabulary
Contact = person inside org; Lead = inquiry for an interest/course and branch; Conversation = channel thread, may attach active lead; Catalogue = verified versioned facts; Demo Session = resource/time/capacity; Booking = seat reservation; Admission = enrolment evidence, not payment; Task = owned next action; Consent = channel/purpose/proof; SendIntent = durable delivery attempt. No cross-org merge. Contact may have multiple course leads.

All mutations are commands with actor, requestId, expected version, server auth, transactional outbox and audit. No arbitrary stage PATCH. Invalid transition 409/422, allowed actions returned. Admin corrects through audited command, never bypasses invariant.

## State machines

### Lead
NEW -> CONTACTED -> QUALIFIED -> DEMO_BOOKED -> DEMO_ATTENDED -> APPLICATION_PENDING -> ADMITTED.
- NEW/CONTACTED/QUALIFIED/DEMO_BOOKED/DEMO_ATTENDED/APPLICATION_PENDING -> LOST or DISQUALIFIED (reason required, not merely unresponsive). Suspected minor routes staff without automated marketing.
- NEW -> QUALIFIED only staff confirms mandatory facts. CONTACTED only actual meaningful reply accepted/delivered as available or staff logs call outcome, not generic ack.
- QUALIFIED -> APPLICATION_PENDING (demo optional, skip reason); DEMO_BOOKED -> QUALIFIED on cancellation or verified no-show and next task; DEMO_ATTENDED -> QUALIFIED for audited staff correction.
- Any open -> COLD after configured dormancy, no active booking/application and fixed rule or staff decision; COLD -> CONTACTED/QUALIFIED on renewal. Opt-out separate suppression, never same as lost/cold.
- LOST/DISQUALIFIED -> NEW via manager reopen, reason/current consent. ADMITTED terminal for that lead; correct erroneous admission via distinct audited manager + finance action. Repeat interest new linked lead.
Every active lead assignment or unassigned queue; pending next action OR explicit reason. Transition history includes actor, reason, time, version. Course-specific lead duplicates: single active lead per contact/branch/course in v1, unassigned course lead may be assigned on qualification; explicit manager merge with notes/history.

### Booking
Session DRAFT -> OPEN -> CLOSED/CANCELLED -> COMPLETED. Concrete resource UTC time range/capacity; after bookings changes require explicit customer reschedule workflow. Local DB source of truth. Resource overlap prevented through exclusion constraint; seat capacity per session under DB row lock.
Booking REQUESTED -> HELD (5 min, no indefinite promise) -> CONFIRMED (explicit selected slot + confirm). HELD -> EXPIRED/CANCELLED. CONFIRMED -> CANCELLED/RESCHEDULED/ATTENDED/NO_SHOW.
- Lock session, expire holds under same lock, calculate occupied seats HELD/CONFIRMED/ATTENDED, compare capacity, dedupe existing lead/session, create hold. Confirm active hold under lock before expiry, emit event/reminder job transactionally. Never confirm based on stale offered availability.
- Reschedule lock old/new sessions in ascending ID order, allocate target if available, mark old RESCHEDULED and new CONFIRMED atomically. If failed, leave old unchanged. Calendar sync async and health visible; local booking not dependent on remote network.
- ATTENDED staff verifies actual attendance after session start. NO_SHOW only after session end + configured grace (30 min) and staff verification. Unconfirmed reminder not no-show. Manager correction audited.
- Waitlist P1 staff-order by request time; offer expiring hold only after permission. No message blast. Test last remaining seat with 10 concurrent requests -> exactly one active booking.

### Admission and money
APPLICATION_DRAFT -> SUBMITTED -> UNDER_REVIEW -> ACCEPTED/REJECTED/WITHDRAWN -> ENROLLED only after manager verifies enrollment criteria (fee policy may require amount; payment alone not sufficient). ENROLLED -> CANCELLED with evidenced correction/permissions. Refund separate ledger. Human decisions, no bias-based automated admission.
Payment obligation PENDING -> PARTIAL -> PAID or VOID. Raw provider status separate. Transaction REPORTED -> VERIFIED/REJECTED; confirmed refunds separate immutable rows, derive PARTIALLY_REFUNDED/REFUNDED. Server verifies signed event/fetch or finance manual evidence; screenshot not evidence alone. Integer paise, INR, sums of verified captures less confirmed refunds. Refund never LLM-triggered. SaaS subscription vs tuition distinct account, secret, purpose and ledger; first-party institute-owned tuition links optional later, v1 manual finance records enough.

### Conversation, modes, consent
OPEN/WAITING_CUSTOMER/WAITING_STAFF/RESOLVED; assignment and priority separate. Effective mode precedence platform disabled > tenant OFF > channel disabled > thread HUMAN/OFF > DRAFT > GUARDED. Takeover increments thread epoch, no auto-resume; stop unsent autonomous jobs, explicit release to current policy. Internal notes never transmitted.
Outbound QUEUED -> POLICY_BLOCKED or SUBMITTING -> ACCEPTED -> SENT -> DELIVERED -> READ; FAILED/CANCELLED before acceptance, UNKNOWN when network ambiguous. Out-of-order status retained history; derive valid monotonic visible state. ACCEPTED is provider acknowledgement, not delivery; don't fake read ticks.
Consent UNKNOWN -> GRANTED -> REVOKED/EXPIRED; only explicit evidence + notice revision new grant. Separate SERVICE_RESPONSE, BOOKING_UPDATE, MARKETING per channel (marketing OFF v1). Inbound contact allows handling that inquiry where permitted, not persistent marketing. Deterministic multilingual opt-out; ambiguous opt-out pauses and escalates. Suppression increments epoch and cancels pending sends. Optional minimal confirmation only where permitted. No staff overriding opt-out, no auto resubscribe.

### Tasks and approval
OPEN -> IN_PROGRESS -> DONE/CANCELLED; overdue derived. Snooze changes due time with reason/audit. Dedupe tenant:lead:recipe:trigger:step. One escalation then staff task, no spam.
PROPOSED -> PENDING -> APPROVED/REJECTED/EXPIRED/CANCELLED -> EXECUTING -> EXECUTED/STALE/FAILED. Approval stores payload hash, aggregate version, policy version, actor, scope, expires (default 15 minutes external message; configurable up to 24h internal knowledge publish). Recheck all at execution, if changed STALE; require fresh approval. Network outside transaction; durable intent/unknown state. Approver cannot override suppression or authorise prohibited actions.

## Workflow recipes (fixed versioned recipes)
| ID | Trigger and conditions | Action | Stop conditions |
|---|---|---|---|
| WF-01 | inquiry.created/message.received, dedup, tenant mapping, adult/notice | upsert lead, assignment, display inbox, propose approved answer or task | duplicate; takeover suppress AI |
| WF-02 | lead.opened/qualified with no next action | upsert permissible task due; notify in-app | closed/lost; suppress contact on opt-out |
| WF-03 | user selects concrete demo | capacity lock, hold, ask explicit confirmation | cancellation/expiry/confirmed |
| WF-04 | booking.confirmed, T-24h useful | reminder template/current consent/window, otherwise staff task | booking change/cancel, pause, opt-out, template invalid, quiet hours too late |
| WF-05 | session end+grace and confirmed attendance unknown | staff review task | staff marks attendance/no-show/cancel |
| WF-06 | verified no-show | staff task; optionally approved rebooking message only if category/opt-in allows | response/new booking/opt-out/expiry; max one |
| WF-07 | application/stage event | staff enrolment task | enrolled/rejected/withdrawn |
| WF-08 | payment.verified | update ledger idempotently, recompute metrics, alert finance | refund/dispute -> review |
| WF-09 | opt-out/takeover/channel pause | increment epoch, cancel suppressed pending sends, audit | explicit consent/resume only; no replay backlog |
| WF-10 | daily 18:00 IST digest | in-app aggregate, opted email optional; freshness label | disabled; no chat contents |
| WF-11 | subscription.verified/expiry | change entitlement and grace/read-only; notify owner | reconcile; data export retained |
| WF-12 | policy violation/cost cap | block action, alert, manual route, repeated critical disable | authorized review/reset |

Recipe revision, branch, enabled/mode, quiet hours, transport, cap, stop reason. Store durable jobs/outbox; queue executes. Use recorded revision for attribution but current stricter policy for side effects. No catch-up batch after downtime.

## KPIs and evidence
- Unique lead inquiry = lead created excluding synthetic/demo/imported historical data in a live period. Distinct active course inquiry dedup. First useful response = first meaningful human/approved fact or next action accepted/delivered as known; generic ack excluded. Show median/p90, denominator responded, missing/unknown.
- Cohort conversion based on unique leads created within chosen period and 30-day follow-up window (show immature cohorts). Period event counts separate. One lead counted once per stage. Show attendance rate attended/(attended+verified no-show), exclude cancellations/unknown.
- Assisted admission = eligible completed AI-supported workflow before enrollment and within 30 days. Attributed net receipts = verified captured minus refunds, linked to distinct assisted admission and source/date; manual/human assistance overlap indicated. Not incremental revenue or causal ROI. Use comparable baseline if available with limitations. Refund subtracts at refund date for period ledger; cohort net adjusts original admission, label as-of date.
- Every event id/schemaVersion/org/branch/actor/correlation/time/aggregate/version/redacted payload. Audit before external effect intent and after outcome. No raw chat body in event payload. Metrics recompute from ledger, drill down to authorized records, show time zone/freshness/filters. No synthetic data in live org analytics.
