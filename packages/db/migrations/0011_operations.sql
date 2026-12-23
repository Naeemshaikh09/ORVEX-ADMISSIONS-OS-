BEGIN;
SET LOCAL search_path=admissions,pg_catalog;
GRANT UPDATE(archived_at) ON branches TO orvex_app;
GRANT UPDATE(due_at) ON tasks TO orvex_app;
GRANT UPDATE(status,version,updated_at,permissions_revision) ON memberships TO orvex_app;
CREATE POLICY counsellor_revocation ON memberships AS RESTRICTIVE FOR UPDATE TO orvex_app
 USING(role='COUNSELLOR' AND status='ACTIVE')
 WITH CHECK(role='COUNSELLOR' AND status='REVOKED');
-- First-party local pilot requests are global, not tenant CRM records.
CREATE TABLE pilot_requests(
 request_key uuid PRIMARY KEY, fingerprint text NOT NULL,
 reference uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
 encrypted_payload bytea NOT NULL, notice text NOT NULL CHECK(notice='pilot-demo-v1'),
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT(request_key,fingerprint,encrypted_payload,notice),SELECT(request_key,fingerprint,reference) ON pilot_requests TO orvex_app;
COMMIT;
