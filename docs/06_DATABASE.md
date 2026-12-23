# 06 — Relational data model and transactional guarantees

## Storage rules
PostgreSQL primary; all mutable tenant records use org_id UUID NOT NULL + id UUID primary, UNIQUE(org_id,id) for composite references, branch_id scope where needed; UTC timestamptz; created_at, updated_at, version integer >=1 for command-mutable entities. Immutable ledger/event tables have occurred_at, no destructive edits. Use integer bigint paise at DB (serialize decimal string to API; convert safely), currency char(3) INR. Store timezone IANA, display Asia/Kolkata default. UUID generated server-side. No globally unique phone across tenants. Sensitive fields encrypted where useful (phone/email contact and provider secrets); use tenant-scoped HMAC normalized contact identity for lookup/dedupe and encrypted display values, not plain hash vulnerable to guessing. Normalize +91 only when valid, parse with libphonenumber, support international E.164 if allowed; do not force incorrect number. Avoid free-text PII blobs in logs/events. Soft delete only where life-cycle needed; privacy requests invoke explicit erasure/redaction/purge policy.

## Main ER relationships
~~~mermaid
erDiagram
  ORGANIZATION ||--o{ BRANCH : owns
  ORGANIZATION ||--o{ MEMBERSHIP : authorizes
  USER ||--o{ MEMBERSHIP : joins
  ORGANIZATION ||--o{ CONTACT : owns
  CONTACT ||--o{ LEAD : expresses
  LEAD ||--o{ CONVERSATION : links
  CONVERSATION ||--o{ MESSAGE : contains
  BRANCH ||--o{ COURSE : offers
  COURSE ||--o{ COURSE_VERSION : publishes
  COURSE ||--o{ BATCH : schedules
  BRANCH ||--o{ DEMO_SESSION : hosts
  DEMO_SESSION ||--o{ BOOKING : capacity
  LEAD ||--o{ BOOKING : requests
  LEAD ||--o{ TASK : next_action
  LEAD ||--o{ ADMISSION : applies
  ADMISSION ||--o{ PAYMENT_OBLIGATION : owes
  PAYMENT_OBLIGATION ||--o{ PAYMENT_TX : receives
  CONTACT ||--o{ CONSENT_EVENT : records
  ORGANIZATION ||--o{ AGENT_RUN : evaluates
  ORGANIZATION ||--o{ OUTBOX_EVENT : emits
~~~

## Tables (contract; implement SQL migrations, not just JSON)
Tenant tables have implicit common cols above; append-only noted. All child FKs reference composite org_id/id. Any branch link additionally validate branch belongs to referenced resource; use composite keys where table defines branch association. Nullable IDs explicit. UUID external provider IDs stored text bounded. Enumerations as check or enum migration reviewed. Never expose DB entities directly; map typed DTO.

| Table | Domain columns (required unless ?) | Constraint/index |
|---|---|---|
| organizations | slug, display_name, region, timezone, status TRIAL/ACTIVE/GRACE/READ_ONLY/CLOSED, adult_only, owner_policy_version | unique slug, adult_only true v1 |
| users (global) | issuer, subject, verified_email, display_name, disabled_at? | unique issuer+subject, verified email policy; email verified IdP |
| memberships | user_id, role OWNER/MANAGER/COUNSELLOR/FINANCE/VIEWER, status INVITED/ACTIVE/REVOKED, permissions_revision | unique org+user, at least one owner via transfer tx |
| membership_branches | membership_id, branch_id | unique pair; scope |
| invitations | email_hash, encrypted_email?, role, branch_ids? via child join, token_hash, expires_at, accepted_at?, revoked_at? | unique token_hash, consume atomically |
| sessions (global auth) | session_hash, user_id, auth_time, mfa_verified_at?, expires_at, last_seen_at, revoked_at?, csrf_hash | unique hash, TTL index; no raw token |
| branches | name, timezone, city, locality?, opening_hours json validated, holiday_calendar json, archived_at? | unique org+normalized name, index active |
| contacts | display_name?, adult_status UNKNOWN/CONFIRMED_ADULT/SUSPECTED_MINOR, locale, erased_at? | index org+created |
| contact_identities | contact_id, type PHONE/EMAIL/WEB, normalized_hash, encrypted_value, verified_at?, source | unique org+type+hash active, explicit verify/merge |
| leads | contact_id, branch_id, course_id?, stage, assigned_membership_id?, source, utm_source?, utm_campaign?, first_inquiry_at, qualified_at?, closed_at?, next_action_reason?, suppressed? derived/cached | indexes org+branch+stage+updated,id and org+assignee+stage; unique active lead per contact/branch/course using NULLS NOT DISTINCT partial or coalesce sentinel; manager merge |
| lead_transitions (append) | lead_id, from_stage?, to_stage, actor_ref, reason, occurred_at, lead_version | unique lead+version, index timeline |
| lead_notes | lead_id, author_membership_id, sanitized_body, deleted_at? | scope; internal only |
| conversations | contact_id, lead_id?, branch_id, channel_id, external_thread_key, queue_state, assigned_membership_id?, mode_override, epoch, last_customer_at?, last_message_at?, unread_count? | unique org+channel+external_thread_key; index queue/state/last time |
| messages | conversation_id, direction INBOUND/OUTBOUND/INTERNAL, author_type, author_id?, provider_message_id?, client_command_id?, encrypted_text?, content_kind, locale?, status, reply_to_id?, provider_created_at?, accepted_at?, delivered_at?, received_at, is_useful_response, correlation_id | unique channel/provider id via channel_id denorm or join key index; unique org+client_command_id if set; timeline (org,conversation,received_at,id) |
| message_status_events (append) | message_id, external_event_id, status, occurred_at, received_at | dedupe external event; keep history |
| courses | branch_id, code, name, active, current_published_version_id? | unique org+branch+code; FK version belongs course |
| course_versions | course_id, revision, status DRAFT/PUBLISHED/RETIRED, title, description, price_paise, currency, duration_hours, mode, language, prerequisites, approved_claims, refund_policy, valid_from/to?, approved_by?, approved_at? | unique course+revision; published immutable except retire; validity check |
| batches | course_id, branch_id, course_version_id, start_at,end_at, capacity, mode, status, application_deadline? | check start<end, capacity>0, branch relation |
| resources | branch_id, kind COUNSELLOR/ROOM, name, membership_id?, active | branch scope |
| demo_sessions | branch_id, course_id?, resource_id, starts_at, ends_at, capacity, status | check times/capacity; exclusion resource time active |
| bookings | lead_id, session_id, status, hold_expires_at?, booked_at?, attendance_at?, rescheduled_from_id?, source, confirmed_by?, cancellation_reason? | unique active lead+session; index session+status+hold expiry; transaction lock |
| tasks | lead_id?, conversation_id?, assigned_membership_id?, kind, status, due_at, recipe_key?, dedup_key, reason?, completed_at? | unique org+dedup_key; due index (status,due_at); assignment scope |
| admissions | lead_id, batch_id, course_version_id, status, verified_by?, enrolled_at?, cancelled_at? | unique active enrollment per lead/batch, evidence required |
| payment_obligations | admission_id, amount_due_paise, currency, terms_snapshot, status | nonnegative, audited corrections only |
| payment_transactions (ledger) | obligation_id, provider? MANUAL/RAZORPAY, external_ref?, amount_paise, status REPORTED/VERIFIED/REJECTED, evidence_key?, verified_by?, captured_at? | positive, uniqueness external ref/provider/account, manual duplicate hash |
| refunds (ledger) | payment_transaction_id, external_ref, amount_paise, status, verified_at? | sum confirmed refunds ≤ receipt under lock, unique external |
| consents (current projection) | contact_id, channel_id, purpose, state, version, last_event_id, expires_at? | unique org+contact+channel+purpose |
| consent_events (append) | contact_id, channel_id, purpose, state, evidence_ref?, notice_version, source, actor_ref, occurred_at | record explicit proof, no artificial grant, index latest |
| channels | branch_id?, type WEB/MOCK_WA/WHATSAPP, external_account_id?, external_phone_id?, status, agent_enabled, allowed_origins, credential_ref? | unique provider+external_phone/account as appropriate globally, mapping immutable |
| provider_credentials | channel_id?, provider, ciphertext, key_version, expires_at?, last_checked_at? | no raw keys, KMS envelope, access limited connector |
| message_templates | channel_id, provider_template_id?, name, locale, category, status, body_version, variables_schema, approved_at?, retired_at? | unique channel+provider id/locale; revision |
| send_intents | message_id, channel_id, contact_id, purpose, template_id?, payload_hash, dedup_key, state, not_before, last_attempt_at?, attempts, policy_version, thread_epoch, consent_version?, reserved_cost_paise?, external_message_id?, ambiguity_reason? | unique org+dedup_key; state+due index; recheck policy |
| workflow_recipes | branch_id?, recipe_code, revision, enabled, config_json_validated, published_at | unique org+branch+recipe+revision |
| scheduled_actions | recipe_id, aggregate_id, trigger_event_id, step, due_at,status, lease_until?, dedup_key, attempt | unique org+dedup, due index; durable scheduler |
| approvals | actor_ref, action_kind, payload_json_minimal, payload_hash, aggregate_version, policy_version, status, expires_at, requested_by?, decided_by?, execution_ref?, reason? | unique logical proposal; status expiry |
| agent_policies | branch_id?, revision, effective_mode, allowed_intents, allowed_tools, caps, business_hours, pii_rules, published_by, published_at | immutable revision, pointer current; no arbitrary prompt |
| agent_runs | conversation_id, message_id, policy_version, prompt_version, model_id, status, input_tokens?, output_tokens?, cost_paise?, trace_id, failure_code?, started_at, ended_at? | unique processed run logical key / revisions; no chain-of-thought |
| agent_tool_calls | agent_run_id, tool_name, safe_args_hash, status, auth_result, result_ref?, latency_ms | audit allow/deny/outcome; do not log raw PII |
| knowledge_documents | title, branch_id?, source_kind, storage_key?, source_hash, status, revision, approved_by?, expires_at?, classification | draft/review; approved permitted first-party text |
| knowledge_chunks | document_id, doc_revision, sanitized_text, embedding?, embedding_model?, locale, tsvector, ordinal | tenant/branch filters; unique doc+revision+ordinal; FTS GIN; vector HNSW optional after measured |
| webhook_inbox | provider, event_key, channel_id?, payload_ref_encrypted? or normalized minimal, status, received_at, processed_at?, attempts | unique provider+account+event key, durable ACK, TTL raw minimal |
| outbox_events (append payload) | event_type, schema_version, aggregate_type/id/version, actor_ref, correlation_id, payload_json_ids_only, occurred_at, published_at?, lease_until? | unique event id, ready partial index |
| processed_events | consumer, event_id, processed_at | unique org+consumer+event; same tx as DB effect |
| idempotency_keys | actor_ref, command_route, key, request_hash, status, response_ref_or_safe_json?, expires_at | unique org+actor+route+key; different hash conflict; 24h default |
| audit_events (append) | actor_kind, actor_id?, branch_id?, action, object_type, object_id?, result, reason_code?, correlation_id, redacted_change, occurred_at | append-only app role, index org+time+id, retention partition later |
| usage_events (append) | event_key, feature, units, unit_kind, rate_version, estimated_paise, actual_paise?, status, occurred_at | unique logical key; immutable settlement adjustment |
| usage_periods | plan_period, reserved_units, consumed_units, reserved_cost_paise, consumed_cost_paise, expires_at | unique tenant+period+unit; atomic cap reservation |
| subscriptions | provider_customer_id?, external_subscription_id?, plan_code, status, period_start/end, grace_end?, revision | unique provider reference, current entitlement single active, reconcile |
| invoices | subscription_id, provider_invoice_id?, total_paise, tax_paise?, status, issued_at, receipt_ref? | unique provider ID, snapshot pricing, no generated tax claims before review |
| privacy_requests | contact_id?, requester_verified_at?, kind ACCESS/EXPORT/ERASE/RECTIFY, status, due_at?, legal_hold?, result_ref?, resolved_at? | restricted permission, audit, expiring link |
| import_jobs | actor_id, source_hash, storage_key, status, mapping, counts, validation_report_ref?, committed_at? | idempotent source+commit key, per-row markers and rollback audit |
| import_rows | import_job_id,row_number,row_hash, status, created_record_refs?, error_code? | unique job+row |
| metric_daily (derived) | date_ist, branch_id?, metric_key, numerator, denominator?, value_paise?, computed_at, watermark | unique scope/date/key; recompute read models; not authority |
| support_grants | user_id, scope, reason, expires_at, approved_by, revoked_at? | explicit org permission, separate support role and audit |

Global provider event mapping for first webhook lookup in restricted ingress DB role can return only org/channel routing identifiers, never customer data. Global tables users/sessions/invites lookup use separate narrowly scoped auth repo; no RLS bypass for general app. Tenant identities/credentials never exposed to broad auth role. Plans/rate card global read-only config versioned; provider account uniqueness prevents cross-routing. No patient or Aadhaar tables.

## RLS implementation invariant
- DB owner/migration role separate. App/worker roles NOBYPASSRLS; not table owner. Enable AND FORCE ROW LEVEL SECURITY on tenant tables; policies use current_setting('app.org_id', true) parsed safely (null -> deny). For read/update USING; for insert/update WITH CHECK. No default cross-tenant query. Every transaction obtains single connection and sets scope via set_config(...,true), not session variable. Membership resolution on server before setting tenant; branch/assignment checks in domain + scoped query. Never accept an org ID in untrusted model payload.
- Test no scope -> zero rows/insert fail, A -> cannot read/write B, pooling resets scope, worker jobs same. Test composite FK can't link lead A to contact B even if RLS bypass test migration. Query context never set from public URL without token/membership.

Example migration pattern (adapt table names/types to actual schema; do not run before base tables):
~~~sql
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads FORCE ROW LEVEL SECURITY;
CREATE POLICY leads_tenant ON leads
  FOR ALL TO orvex_app, orvex_worker
  USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid);
-- Use composite referencing key for tenant isolation:
ALTER TABLE contacts ADD CONSTRAINT contacts_org_id_id_uniq UNIQUE(org_id,id);
ALTER TABLE leads ADD CONSTRAINT leads_contact_org_fk
  FOREIGN KEY (org_id,contact_id) REFERENCES contacts(org_id,id);
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE demo_sessions ADD CONSTRAINT demo_resource_no_overlap
  EXCLUDE USING gist (org_id WITH =, resource_id WITH =, tstzrange(starts_at,ends_at,'[)') WITH &&)
  WHERE (status IN ('OPEN','CLOSED'));
~~~
No duplicate unique constraint if generated ORM already created it. Verify extensions and deployment permissions. Booking seat algorithm uses SELECT session FOR UPDATE and verifies count/holds; no unprotected read-then-write or Redis-only lock. Use sorted order for reschedule and retry serialization/deadlock bounded. Money ledger lock obligation/tx before refund. Obsolete holds expire under lock before capacity check.

## Migrations, storage, query plans
Versioned expand/contract migrations; no destructive prod automatic migration on app start. Create indexes concurrently when necessary with explicit nontransaction migration; backup and stage restore. Query plans on realistic 100k seed; cursor indexes, FTS/vector evaluate tenant filter. Partition audit/messages by time only when measured and privacy/concurrency reviewed. Use HNSW only after exact retrieval eval; filter tenancy before candidates or use verified partition design; no cross-tenant reranking. Text from allowed documents only, no user messages stored as embeddings for training. Raw webhook retention minimized (e.g. 7 days target; configure with counsel); application security audit 180d target where applicable, no raw transcript in security logs. Backups encrypted, delete via retention rotation/legal hold. Export snapshot with scope watermark, PII encrypted link expiring. See 09 for rights/retention.
