BEGIN;
SET LOCAL search_path=admissions,pg_catalog;
CREATE TABLE conversations(
 org_id uuid NOT NULL,id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 lead_id uuid NOT NULL,session_hash text NOT NULL,channel text NOT NULL DEFAULT 'WEB' CHECK(channel='WEB'),
 taken_by uuid, epoch integer NOT NULL DEFAULT 1 CHECK(epoch>0),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(org_id,id),UNIQUE(org_id,session_hash),
 FOREIGN KEY(org_id,lead_id) REFERENCES leads(org_id,id),
 FOREIGN KEY(org_id,taken_by) REFERENCES memberships(org_id,user_id)
);
CREATE INDEX thread_queue ON conversations(org_id,updated_at DESC,id);
CREATE TABLE thread_entries(
 org_id uuid NOT NULL,conversation_id uuid NOT NULL,version integer NOT NULL CHECK(version>0),
 kind text NOT NULL CHECK(kind IN ('INBOUND','REPLY','NOTE','TAKEOVER','RELEASE')),
 actor_id uuid NOT NULL,command_key uuid NOT NULL,fingerprint text NOT NULL,
 encrypted_text bytea,occurred_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(org_id,conversation_id,version), UNIQUE(org_id,actor_id,command_key),
 FOREIGN KEY(org_id,conversation_id) REFERENCES conversations(org_id,id),
 FOREIGN KEY(org_id,actor_id) REFERENCES memberships(org_id,user_id),
 CHECK((kind IN ('INBOUND','REPLY','NOTE'))=(encrypted_text IS NOT NULL))
);
DO $$
DECLARE rel text;
BEGIN
 FOREACH rel IN ARRAY ARRAY['conversations','thread_entries'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',rel);
  EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',rel);
  EXECUTE format($p$CREATE POLICY tenant ON %I TO orvex_app
   USING(org_id=nullif(current_setting('app.org_id',true),'')::uuid)
   WITH CHECK(org_id=nullif(current_setting('app.org_id',true),'')::uuid)$p$,rel);
 END LOOP;
END $$;
GRANT SELECT,INSERT ON conversations,thread_entries TO orvex_app;
GRANT UPDATE(version,updated_at,taken_by,epoch) ON conversations TO orvex_app;
COMMIT;
