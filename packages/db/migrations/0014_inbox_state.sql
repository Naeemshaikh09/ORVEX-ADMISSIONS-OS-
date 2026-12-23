BEGIN;
SET LOCAL search_path=admissions,pg_catalog;
CREATE TABLE inbox_state (
 org_id uuid NOT NULL, conversation_id uuid NOT NULL, actor_id uuid NOT NULL,
 version integer NOT NULL CHECK(version>0), read_through integer NOT NULL DEFAULT 0 CHECK(read_through>=0),
 draft bytea, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(org_id,conversation_id,actor_id),
 FOREIGN KEY(org_id,conversation_id) REFERENCES conversations(org_id,id),
 FOREIGN KEY(org_id,actor_id) REFERENCES memberships(org_id,user_id)
);
CREATE TABLE inbox_commands (
 org_id uuid NOT NULL, conversation_id uuid NOT NULL, actor_id uuid NOT NULL,
 command_key uuid NOT NULL, fingerprint text NOT NULL, thread_version integer NOT NULL,
 PRIMARY KEY(org_id,actor_id,command_key),
 FOREIGN KEY(org_id,conversation_id,actor_id) REFERENCES inbox_state
);
DO $$
DECLARE rel text;
BEGIN
 FOREACH rel IN ARRAY ARRAY['inbox_state','inbox_commands'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',rel);
  EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',rel);
  EXECUTE format($p$CREATE POLICY personal ON %I TO orvex_app
   USING(org_id=nullif(current_setting('app.org_id',true),'')::uuid AND actor_id=nullif(current_setting('app.actor_id',true),'')::uuid)
   WITH CHECK(org_id=nullif(current_setting('app.org_id',true),'')::uuid AND actor_id=nullif(current_setting('app.actor_id',true),'')::uuid)$p$,rel);
 END LOOP;
END $$;
GRANT SELECT,INSERT ON inbox_state,inbox_commands TO orvex_app;
GRANT UPDATE(version,read_through,draft,updated_at) ON inbox_state TO orvex_app;
COMMIT;
