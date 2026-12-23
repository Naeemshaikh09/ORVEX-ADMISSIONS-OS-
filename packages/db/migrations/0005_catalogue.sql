BEGIN;
SET LOCAL search_path=admissions,pg_catalog;
CREATE TABLE courses (
 org_id uuid NOT NULL REFERENCES organizations, id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 branch_id uuid NOT NULL, code text NOT NULL CHECK(code ~ '^[A-Z0-9][A-Z0-9_-]{0,31}$'),
 name text NOT NULL, active boolean NOT NULL DEFAULT true,
 current_published_version_id uuid, version integer NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(org_id,id), UNIQUE(org_id,branch_id,code),
 FOREIGN KEY(org_id,branch_id) REFERENCES branches(org_id,id)
);
CREATE TABLE course_versions (
 org_id uuid NOT NULL, id uuid PRIMARY KEY DEFAULT gen_random_uuid(), course_id uuid NOT NULL,
 revision integer NOT NULL CHECK(revision>0), status text NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','PUBLISHED')),
 title text NOT NULL, description text NOT NULL, price_paise bigint NOT NULL CHECK(price_paise>=0),
 currency text NOT NULL DEFAULT 'INR' CHECK(currency='INR'), fee_terms text NOT NULL,
 duration_hours integer NOT NULL CHECK(duration_hours>0), mode text NOT NULL CHECK(mode IN ('Classroom','Online','Hybrid')),
 language text NOT NULL, prerequisites text NOT NULL, refund_policy text NOT NULL,
 valid_from timestamptz, valid_to timestamptz NOT NULL, approved_by uuid, approved_at timestamptz,
 CHECK((status='DRAFT' AND approved_by IS NULL AND approved_at IS NULL AND valid_from IS NULL)
 OR (status='PUBLISHED' AND approved_by IS NOT NULL AND approved_at IS NOT NULL AND valid_from IS NOT NULL AND valid_to>valid_from)),
 UNIQUE(org_id,id), UNIQUE(org_id,course_id,id), UNIQUE(org_id,course_id,revision),
 FOREIGN KEY(org_id,course_id) REFERENCES courses(org_id,id),
 FOREIGN KEY(org_id,approved_by) REFERENCES memberships(org_id,user_id)
);
ALTER TABLE courses ADD FOREIGN KEY(org_id,id,current_published_version_id)
 REFERENCES course_versions(org_id,course_id,id);
CREATE TABLE catalogue_commands (
 org_id uuid NOT NULL, actor_id uuid NOT NULL, command_key uuid NOT NULL,
 fingerprint text NOT NULL, course_id uuid NOT NULL, result_version integer NOT NULL,
 PRIMARY KEY(org_id,actor_id,command_key),
 FOREIGN KEY(org_id,actor_id) REFERENCES memberships(org_id,user_id),
 FOREIGN KEY(org_id,course_id) REFERENCES courses(org_id,id) DEFERRABLE INITIALLY DEFERRED
);
DO $$
DECLARE rel text;
BEGIN
 FOREACH rel IN ARRAY ARRAY['courses','course_versions','catalogue_commands'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',rel);
  EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',rel);
  EXECUTE format($p$CREATE POLICY tenant ON %I TO orvex_app
   USING(org_id=nullif(current_setting('app.org_id',true),'')::uuid)
   WITH CHECK(org_id=nullif(current_setting('app.org_id',true),'')::uuid)$p$,rel);
 END LOOP;
END $$;
CREATE POLICY draft_only ON course_versions AS RESTRICTIVE FOR UPDATE TO orvex_app
 USING(status='DRAFT') WITH CHECK(status='PUBLISHED');
CREATE POLICY insert_draft ON course_versions AS RESTRICTIVE FOR INSERT TO orvex_app WITH CHECK(status='DRAFT');
GRANT SELECT,INSERT ON courses,course_versions,catalogue_commands TO orvex_app;
GRANT UPDATE(current_published_version_id,version,updated_at) ON courses TO orvex_app;
GRANT UPDATE(status,approved_by,approved_at,valid_from) ON course_versions TO orvex_app;
COMMIT;
