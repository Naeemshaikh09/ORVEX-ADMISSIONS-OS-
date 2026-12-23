BEGIN;
SET LOCAL search_path=admissions,pg_catalog;
ALTER TABLE tasks ADD COLUMN escalated_at timestamptz;
CREATE INDEX pending_escalation ON tasks(due_at,id) WHERE status='OPEN' AND escalated_at IS NULL;
CREATE POLICY task_routes ON tasks FOR SELECT TO orvex_dispatch
 USING(status='OPEN' AND due_at<now() AND escalated_at IS NULL);
GRANT SELECT(org_id,id,due_at,status,escalated_at) ON tasks TO orvex_dispatch;
GRANT CREATE ON SCHEMA admissions TO orvex_dispatch;
CREATE FUNCTION admissions.due_routes() RETURNS TABLE(org_id uuid,id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT t.org_id,t.id FROM admissions.tasks t
 WHERE t.status='OPEN' AND t.due_at<now() AND t.escalated_at IS NULL
 ORDER BY t.due_at,t.id LIMIT 20
$$;
ALTER FUNCTION admissions.due_routes() OWNER TO orvex_dispatch;
REVOKE CREATE ON SCHEMA admissions FROM orvex_dispatch;
REVOKE ALL ON FUNCTION admissions.due_routes() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admissions.due_routes() TO orvex_worker;
CREATE POLICY worker_task ON tasks TO orvex_worker
 USING(org_id=nullif(current_setting('app.org_id',true),'')::uuid)
 WITH CHECK(org_id=nullif(current_setting('app.org_id',true),'')::uuid);
GRANT SELECT(org_id,id,status,due_at,escalated_at,version),UPDATE(escalated_at,version,updated_at) ON tasks TO orvex_worker;
COMMIT;
