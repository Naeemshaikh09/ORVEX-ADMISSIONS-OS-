BEGIN;
CREATE ROLE orvex_app NOLOGIN NOBYPASSRLS;
CREATE ROLE orvex_worker NOLOGIN NOBYPASSRLS;
CREATE SCHEMA admissions;
SET LOCAL search_path = admissions, pg_catalog;
GRANT USAGE ON SCHEMA admissions TO orvex_app, orvex_worker;

CREATE TABLE organizations (
  org_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  display_name text NOT NULL,
  region text NOT NULL,
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  status text NOT NULL CHECK (status IN ('TRIAL','ACTIVE','GRACE','READ_ONLY','CLOSED')),
  adult_only boolean NOT NULL DEFAULT true CHECK (adult_only),
  owner_policy_version integer NOT NULL DEFAULT 1,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issuer text NOT NULL,
  subject text NOT NULL,
  verified_email text NOT NULL,
  display_name text NOT NULL,
  disabled_at timestamptz,
  UNIQUE (issuer, subject)
);
CREATE TABLE memberships (
  org_id uuid NOT NULL REFERENCES organizations,
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users,
  role text NOT NULL CHECK (role IN ('OWNER','MANAGER','COUNSELLOR','FINANCE','VIEWER')),
  status text NOT NULL CHECK (status IN ('INVITED','ACTIVE','REVOKED')),
  permissions_revision integer NOT NULL DEFAULT 1,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id,id), UNIQUE (org_id,user_id)
);
CREATE TABLE branches (
  org_id uuid NOT NULL REFERENCES organizations,
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  city text NOT NULL,
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  opening_hours jsonb NOT NULL DEFAULT '{}',
  holiday_calendar jsonb NOT NULL DEFAULT '[]',
  archived_at timestamptz,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id,id)
);
CREATE UNIQUE INDEX branch_name ON branches (org_id, lower(trim(name)));
CREATE TABLE audit_events (
  org_id uuid NOT NULL REFERENCES organizations,
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid,
  actor_kind text NOT NULL,
  actor_id uuid,
  action text NOT NULL,
  object_type text NOT NULL,
  object_id uuid NOT NULL,
  result text NOT NULL,
  correlation_id uuid NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id,id),
  FOREIGN KEY (org_id,branch_id) REFERENCES branches(org_id,id)
);
CREATE INDEX audit_history ON audit_events (org_id, occurred_at DESC, id);
CREATE TABLE outbox_events (
  org_id uuid NOT NULL REFERENCES organizations,
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  schema_version integer NOT NULL CHECK (schema_version > 0),
  aggregate_type text NOT NULL,
  aggregate_id uuid NOT NULL,
  aggregate_version integer NOT NULL CHECK (aggregate_version > 0),
  actor_ref uuid NOT NULL,
  correlation_id uuid NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  lease_until timestamptz,
  UNIQUE (org_id,id)
);
CREATE INDEX pending_outbox ON outbox_events (org_id, occurred_at) WHERE published_at IS NULL;

DO $migration$
DECLARE rel text;
BEGIN
  FOREACH rel IN ARRAY ARRAY['organizations','memberships','branches','audit_events','outbox_events'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', rel);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', rel);
    EXECUTE format($policy$
      CREATE POLICY tenant ON %I TO orvex_app, orvex_worker
      USING (org_id = nullif(current_setting('app.org_id', true),'')::uuid)
      WITH CHECK (org_id = nullif(current_setting('app.org_id', true),'')::uuid)
    $policy$, rel);
  END LOOP;
END
$migration$;
GRANT SELECT ON organizations, memberships, branches TO orvex_app, orvex_worker;
GRANT INSERT ON audit_events, outbox_events TO orvex_app, orvex_worker;
GRANT SELECT, UPDATE (published_at,lease_until) ON outbox_events TO orvex_worker;
COMMIT;
