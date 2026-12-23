BEGIN;
SET LOCAL search_path=admissions,pg_catalog;
CREATE TABLE contact_stops (
 org_id uuid NOT NULL,contact_id uuid NOT NULL,recorded_by uuid NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(org_id,contact_id),
 FOREIGN KEY(org_id,contact_id) REFERENCES contacts(org_id,id),
 FOREIGN KEY(org_id,recorded_by) REFERENCES memberships(org_id,user_id)
);
CREATE TABLE privacy_requests (
 org_id uuid NOT NULL,id uuid PRIMARY KEY DEFAULT gen_random_uuid(),lead_id uuid NOT NULL,
 session_hash text NOT NULL,kind text NOT NULL CHECK(kind IN ('ACCESS','EXPORT','RECTIFY','ERASE')),
 created_at timestamptz NOT NULL DEFAULT now(),review_at timestamptz,reviewer uuid,
 command_key uuid,version integer NOT NULL DEFAULT 1,
 UNIQUE(org_id,id),UNIQUE(org_id,session_hash,kind),UNIQUE(org_id,reviewer,command_key),
 CHECK((version=1 AND review_at IS NULL AND reviewer IS NULL AND command_key IS NULL)
 OR (version=2 AND review_at IS NOT NULL AND reviewer IS NOT NULL AND command_key IS NOT NULL)),
 FOREIGN KEY(org_id,lead_id) REFERENCES leads(org_id,id),
 FOREIGN KEY(org_id,reviewer) REFERENCES memberships(org_id,user_id)
);
CREATE INDEX privacy_queue ON privacy_requests(org_id,created_at,id);
DO $$
DECLARE rel text;
BEGIN
 FOREACH rel IN ARRAY ARRAY['contact_stops','privacy_requests'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',rel);
  EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',rel);
  EXECUTE format($p$CREATE POLICY tenant ON %I TO orvex_app
    USING(org_id=nullif(current_setting('app.org_id',true),'')::uuid)
    WITH CHECK(org_id=nullif(current_setting('app.org_id',true),'')::uuid)$p$,rel);
 END LOOP;
END $$;
GRANT SELECT,INSERT ON contact_stops,privacy_requests TO orvex_app;
GRANT UPDATE(review_at,reviewer,command_key,version) ON privacy_requests TO orvex_app;
CREATE VIEW active_web_permissions WITH (security_invoker=true) AS
 SELECT p.org_id,p.lead_id,p.session_hash,p.expires_at
 FROM web_permissions p JOIN leads l ON l.org_id=p.org_id AND l.id=p.lead_id
 WHERE p.state='GRANTED' AND p.expires_at>statement_timestamp()
 AND NOT EXISTS(SELECT FROM web_permissions r WHERE r.org_id=p.org_id AND r.session_hash=p.session_hash AND r.state='REVOKED')
 AND NOT EXISTS(SELECT FROM contact_stops s WHERE s.org_id=l.org_id AND s.contact_id=l.contact_id);
GRANT SELECT ON active_web_permissions TO orvex_app;
COMMIT;
