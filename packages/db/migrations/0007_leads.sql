BEGIN;
SET LOCAL search_path=admissions,pg_catalog;
CREATE TABLE branch_counsellors(
 org_id uuid NOT NULL,branch_id uuid NOT NULL,membership_id uuid NOT NULL,label text NOT NULL,
 PRIMARY KEY(org_id,branch_id,membership_id),
 FOREIGN KEY(org_id,branch_id) REFERENCES branches(org_id,id),
 FOREIGN KEY(org_id,membership_id) REFERENCES memberships(org_id,id)
);
CREATE TABLE contacts(
 org_id uuid NOT NULL REFERENCES organizations,id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 adult_status text NOT NULL CHECK(adult_status='CONFIRMED_ADULT'),
 created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(org_id,id)
);
CREATE TABLE contact_identities(
 org_id uuid NOT NULL,contact_id uuid NOT NULL,type text NOT NULL CHECK(type IN ('PHONE','EMAIL')),
 normalized_hash text NOT NULL,encrypted_value bytea NOT NULL,source text NOT NULL DEFAULT 'MANUAL',
 PRIMARY KEY(org_id,type,normalized_hash),UNIQUE(org_id,contact_id),
 FOREIGN KEY(org_id,contact_id) REFERENCES contacts(org_id,id)
);
CREATE TABLE leads(
 org_id uuid NOT NULL,id uuid PRIMARY KEY DEFAULT gen_random_uuid(),contact_id uuid NOT NULL,
 branch_id uuid NOT NULL,course_id uuid NOT NULL,assigned_membership_id uuid NOT NULL,
 source text NOT NULL DEFAULT 'MANUAL',stage text NOT NULL DEFAULT 'NEW'
 CHECK(stage IN ('NEW','CONTACTED','QUALIFIED','LOST','DISQUALIFIED')),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(org_id,id),
 FOREIGN KEY(org_id,branch_id,assigned_membership_id) REFERENCES branch_counsellors,
 FOREIGN KEY(org_id,course_id,branch_id) REFERENCES courses(org_id,id,branch_id),
 FOREIGN KEY(org_id,contact_id) REFERENCES contacts(org_id,id)
);
CREATE UNIQUE INDEX active_interest ON leads(org_id,contact_id,branch_id,course_id)
 WHERE stage NOT IN ('LOST','DISQUALIFIED');
CREATE INDEX lead_activity ON leads(org_id,updated_at DESC,id);
CREATE TABLE tasks(
 org_id uuid NOT NULL,id uuid PRIMARY KEY DEFAULT gen_random_uuid(),lead_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('Review enquiry','Discuss course','Review demo options')),
 due_at timestamptz NOT NULL,status text NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','DONE','CANCELLED')),
 completed_at timestamptz,reason text,version integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(org_id,id), FOREIGN KEY(org_id,lead_id) REFERENCES leads(org_id,id)
);
CREATE UNIQUE INDEX lead_next_task ON tasks(org_id,lead_id) WHERE status='OPEN';
CREATE INDEX task_due ON tasks(org_id,due_at) WHERE status='OPEN';
CREATE TABLE lead_history(
 org_id uuid NOT NULL,lead_id uuid NOT NULL,version integer NOT NULL,actor_id uuid NOT NULL,
 command_key uuid NOT NULL,fingerprint text NOT NULL,action text NOT NULL,detail text NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(org_id,lead_id,version),
 UNIQUE(org_id,actor_id,command_key), FOREIGN KEY(org_id,lead_id) REFERENCES leads(org_id,id),
 FOREIGN KEY(org_id,actor_id) REFERENCES memberships(org_id,user_id)
);
DO $$
DECLARE rel text;
BEGIN
 FOREACH rel IN ARRAY ARRAY['branch_counsellors','contacts','contact_identities','leads','tasks','lead_history'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',rel);
  EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',rel);
  EXECUTE format($p$CREATE POLICY tenant ON %I TO orvex_app
    USING(org_id=nullif(current_setting('app.org_id',true),'')::uuid)
    WITH CHECK(org_id=nullif(current_setting('app.org_id',true),'')::uuid)$p$,rel);
 END LOOP;
END $$;
GRANT SELECT ON branch_counsellors TO orvex_app;
GRANT SELECT,INSERT ON contacts,contact_identities,leads,tasks,lead_history TO orvex_app;
GRANT UPDATE(stage,assigned_membership_id,updated_at,version) ON leads TO orvex_app;
GRANT UPDATE(status,completed_at,reason,version,updated_at) ON tasks TO orvex_app;
COMMIT;
