\set ON_ERROR_STOP on
SET search_path = admissions, pg_catalog;
INSERT INTO organizations(org_id,slug,display_name,region,status) VALUES
 ('aaaaaaaa-0000-4000-8000-000000000001', 'northstar','Northstar Skills Lab','IN','TRIAL'),
 ('bbbbbbbb-0000-4000-8000-000000000001', 'vertex','Vertex Career Studio','IN','TRIAL');
INSERT INTO branches(org_id,id,name,city)
SELECT org_id,org_id,'Main',CASE slug WHEN 'vertex' THEN 'Pune' ELSE 'Nashik' END FROM organizations;
INSERT INTO users(id,issuer,subject,verified_email,display_name)
SELECT org_id,'fixture',slug,slug || '@example.invalid','Demo Owner' FROM organizations;
INSERT INTO memberships(org_id,user_id,role,status)
SELECT org_id,org_id,'OWNER','ACTIVE' FROM organizations;

SET ROLE orvex_app;
BEGIN;
DO $test$
BEGIN
  IF EXISTS (SELECT FROM branches) THEN RAISE EXCEPTION 'unscoped read'; END IF;
  BEGIN
    INSERT INTO audit_events(org_id,actor_kind,action,object_type,object_id,result,correlation_id)
    VALUES ('aaaaaaaa-0000-4000-8000-000000000001','TEST','check','branch',gen_random_uuid(),'OK',gen_random_uuid());
    RAISE EXCEPTION 'unscoped insert';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('app.org_id','aaaaaaaa-0000-4000-8000-000000000001',true);
  IF (SELECT count(*) FROM organizations) <> 1 OR (SELECT count(*) FROM memberships) <> 1
    OR (SELECT count(*) FROM branches) <> 1 OR NOT EXISTS (SELECT FROM branches WHERE city='Nashik')
    THEN RAISE EXCEPTION 'scope failure'; END IF;
  INSERT INTO audit_events(org_id,branch_id,actor_kind,action,object_type,object_id,result,correlation_id)
  SELECT org_id,id,'TEST','check','branch',id,'OK',gen_random_uuid() FROM branches;
  BEGIN
    INSERT INTO audit_events(org_id,branch_id,actor_kind,action,object_type,object_id,result,correlation_id)
    VALUES ('aaaaaaaa-0000-4000-8000-000000000001','bbbbbbbb-0000-4000-8000-000000000001','TEST','check','branch',gen_random_uuid(),'OK',gen_random_uuid());
    RAISE EXCEPTION 'cross-org reference';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO audit_events(org_id,actor_kind,action,object_type,object_id,result,correlation_id)
    VALUES ('bbbbbbbb-0000-4000-8000-000000000001','TEST','check','branch',gen_random_uuid(),'OK',gen_random_uuid());
    RAISE EXCEPTION 'cross-org insert';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF has_table_privilege('audit_events','UPDATE') OR has_table_privilege('audit_events','DELETE')
    OR has_table_privilege('users','SELECT') THEN RAISE EXCEPTION 'excess grants'; END IF;
END
$test$;
COMMIT;
DO $reuse$
BEGIN
  IF EXISTS (SELECT FROM branches) THEN RAISE EXCEPTION 'stale scope'; END IF;
  PERFORM set_config('app.org_id','bbbbbbbb-0000-4000-8000-000000000001',true);
  IF NOT EXISTS (SELECT FROM branches WHERE city='Pune') OR EXISTS (SELECT FROM branches WHERE city='Nashik')
    THEN RAISE EXCEPTION 'scope switch'; END IF;
END
$reuse$;
RESET ROLE;
SET ROLE orvex_worker;
BEGIN;
DO $test$
BEGIN
  IF EXISTS (SELECT FROM branches) THEN RAISE EXCEPTION 'unscoped read'; END IF;
  BEGIN
    INSERT INTO audit_events(org_id,actor_kind,action,object_type,object_id,result,correlation_id)
    VALUES ('aaaaaaaa-0000-4000-8000-000000000001','TEST','check','branch',gen_random_uuid(),'OK',gen_random_uuid());
    RAISE EXCEPTION 'unscoped insert';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('app.org_id','aaaaaaaa-0000-4000-8000-000000000001',true);
  IF (SELECT count(*) FROM organizations) <> 1 OR (SELECT count(*) FROM memberships) <> 1
    OR (SELECT count(*) FROM branches) <> 1 OR NOT EXISTS (SELECT FROM branches WHERE city='Nashik')
    THEN RAISE EXCEPTION 'scope failure'; END IF;
  INSERT INTO audit_events(org_id,branch_id,actor_kind,action,object_type,object_id,result,correlation_id)
  SELECT org_id,id,'TEST','check','branch',id,'OK',gen_random_uuid() FROM branches;
  BEGIN
    INSERT INTO audit_events(org_id,branch_id,actor_kind,action,object_type,object_id,result,correlation_id)
    VALUES ('aaaaaaaa-0000-4000-8000-000000000001','bbbbbbbb-0000-4000-8000-000000000001','TEST','check','branch',gen_random_uuid(),'OK',gen_random_uuid());
    RAISE EXCEPTION 'cross-org reference';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO audit_events(org_id,actor_kind,action,object_type,object_id,result,correlation_id)
    VALUES ('bbbbbbbb-0000-4000-8000-000000000001','TEST','check','branch',gen_random_uuid(),'OK',gen_random_uuid());
    RAISE EXCEPTION 'cross-org insert';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF has_table_privilege('audit_events','UPDATE') OR has_table_privilege('audit_events','DELETE')
    OR has_table_privilege('users','SELECT') THEN RAISE EXCEPTION 'excess grants'; END IF;
END
$test$;
COMMIT;
DO $reuse$
BEGIN
  IF EXISTS (SELECT FROM branches) THEN RAISE EXCEPTION 'stale scope'; END IF;
  PERFORM set_config('app.org_id','bbbbbbbb-0000-4000-8000-000000000001',true);
  IF NOT EXISTS (SELECT FROM branches WHERE city='Pune') OR EXISTS (SELECT FROM branches WHERE city='Nashik')
    THEN RAISE EXCEPTION 'scope switch'; END IF;
END
$reuse$;
RESET ROLE;
