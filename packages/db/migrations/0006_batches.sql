BEGIN;
SET LOCAL search_path=admissions,pg_catalog;
ALTER TABLE course_versions ADD COLUMN approved_claims text[] NOT NULL DEFAULT '{}'
 CHECK (approved_claims <@ ARRAY['PROJECTS','LAB_ACCESS','MENTOR_SESSIONS']::text[]),
 ADD UNIQUE(org_id,course_id,id,status,mode);
ALTER TABLE courses ADD UNIQUE(org_id,id,branch_id);
CREATE TABLE batches (
 org_id uuid NOT NULL, id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 branch_id uuid NOT NULL, course_id uuid NOT NULL, course_version_id uuid NOT NULL,
 publication text GENERATED ALWAYS AS ('PUBLISHED'::text) STORED,
 mode text NOT NULL, start_at timestamptz NOT NULL, end_at timestamptz NOT NULL,
 capacity integer NOT NULL CHECK(capacity>0), CHECK(end_at>start_at),
 status text NOT NULL DEFAULT 'SCHEDULED' CHECK(status IN ('SCHEDULED','CANCELLED')),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(org_id,id), UNIQUE(org_id,course_id,start_at),
 FOREIGN KEY(org_id,course_id,branch_id) REFERENCES courses(org_id,id,branch_id),
 FOREIGN KEY(org_id,course_id,course_version_id,publication,mode)
 REFERENCES course_versions(org_id,course_id,id,status,mode)
);
ALTER TABLE batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE batches FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON batches TO orvex_app
 USING(org_id=nullif(current_setting('app.org_id',true),'')::uuid)
 WITH CHECK(org_id=nullif(current_setting('app.org_id',true),'')::uuid);
GRANT SELECT,INSERT ON batches TO orvex_app;
GRANT UPDATE(name) ON courses TO orvex_app;
COMMIT;
