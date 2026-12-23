BEGIN;
CREATE TABLE admissions.simulations (
 org_id uuid NOT NULL REFERENCES admissions.organizations,
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 actor_id uuid NOT NULL,
 command_key uuid NOT NULL,
 scenario text NOT NULL CHECK (scenario IN ('delivery','duplicate','timeout','disabled')),
 status text NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED','DELIVERED','UNKNOWN','BLOCKED')),
 version integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(org_id,id),
 UNIQUE(org_id,actor_id,command_key),
 FOREIGN KEY(org_id,actor_id) REFERENCES admissions.memberships(org_id,user_id),
 CHECK ((version=1 AND status='QUEUED') OR (version=2 AND status<>'QUEUED'))
);
CREATE INDEX recent_simulations ON admissions.simulations(org_id,created_at DESC,id);
ALTER TABLE admissions.simulations ENABLE ROW LEVEL SECURITY;
ALTER TABLE admissions.simulations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON admissions.simulations TO orvex_app,orvex_worker
 USING (org_id=nullif(current_setting('app.org_id',true),'')::uuid)
 WITH CHECK (org_id=nullif(current_setting('app.org_id',true),'')::uuid);
GRANT SELECT, INSERT(org_id,actor_id,command_key,scenario) ON admissions.simulations TO orvex_app;
GRANT SELECT, UPDATE(status,version,updated_at) ON admissions.simulations TO orvex_worker;

-- Routing only: the queue consumer never accepts a tenant from a caller.
CREATE ROLE orvex_dispatch NOLOGIN NOBYPASSRLS;
GRANT USAGE,CREATE ON SCHEMA admissions TO orvex_dispatch;
GRANT SELECT(org_id,id,occurred_at,event_type,schema_version,published_at) ON admissions.outbox_events TO orvex_dispatch;
CREATE POLICY simulation_routes ON admissions.outbox_events FOR SELECT TO orvex_dispatch
 USING (event_type='simulation.requested.v1' AND schema_version=1 AND published_at IS NULL);
CREATE FUNCTION admissions.pending_simulations()
RETURNS TABLE(org_id uuid,id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp
AS $$
 SELECT e.org_id,e.id FROM admissions.outbox_events e
 WHERE e.event_type='simulation.requested.v1' AND e.schema_version=1 AND e.published_at IS NULL
 ORDER BY e.occurred_at,e.id LIMIT 20
$$;
ALTER FUNCTION admissions.pending_simulations() OWNER TO orvex_dispatch;
REVOKE CREATE ON SCHEMA admissions FROM orvex_dispatch;
REVOKE ALL ON FUNCTION admissions.pending_simulations() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admissions.pending_simulations() TO orvex_worker;
COMMIT;
