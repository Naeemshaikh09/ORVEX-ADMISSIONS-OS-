BEGIN;
SET LOCAL search_path=admissions,pg_catalog;
ALTER TABLE memberships DROP CONSTRAINT memberships_role_check;
ALTER TABLE memberships ADD CHECK(role IN ('OWNER','MANAGER','COUNSELLOR','FINANCE','VIEWER','WIDGET'));
CREATE TABLE web_permissions(
 org_id uuid NOT NULL, session_hash text NOT NULL, lead_id uuid NOT NULL,
 notice text NOT NULL, purpose text NOT NULL CHECK(purpose='SERVICE_RESPONSE'),
 channel text NOT NULL CHECK(channel='WEB'), state text NOT NULL CHECK(state IN ('GRANTED','REVOKED')),
 occurred_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz NOT NULL,
 PRIMARY KEY(org_id,session_hash,state),
 FOREIGN KEY(org_id,lead_id) REFERENCES leads(org_id,id)
);
ALTER TABLE web_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE web_permissions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON web_permissions TO orvex_app
 USING(org_id=nullif(current_setting('app.org_id',true),'')::uuid)
 WITH CHECK(org_id=nullif(current_setting('app.org_id',true),'')::uuid);
GRANT SELECT,INSERT ON web_permissions TO orvex_app;
COMMIT;
