-- Synthetic fixture setup as migration role, then all checks as the app role.
BEGIN;
SET LOCAL search_path=admissions,pg_catalog;
INSERT INTO branch_counsellors(org_id,branch_id,membership_id,label)
 SELECT org_id,org_id,id,'Test assignment' FROM memberships;
INSERT INTO contacts(org_id,id,adult_status)
 SELECT org_id,org_id,'CONFIRMED_ADULT' FROM organizations;
INSERT INTO courses(org_id,id,branch_id,code,name)
 SELECT org_id,org_id,org_id,'LOCAL','Fixture' FROM organizations;
SET LOCAL ROLE orvex_app;
DO $$
DECLARE
 a uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
 b uuid := 'bbbbbbbb-0000-4000-8000-000000000001';
 staff uuid;
BEGIN
 PERFORM set_config('app.org_id',a::text,true);
 SELECT membership_id INTO STRICT staff FROM branch_counsellors;
 BEGIN
  INSERT INTO leads(org_id,branch_id,contact_id,course_id,assigned_membership_id)
  VALUES(a,a,b,a,staff);
  RAISE EXCEPTION 'foreign contact accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 INSERT INTO leads(org_id,id,branch_id,contact_id,course_id,assigned_membership_id)
 VALUES(a,a,a,a,a,staff);
 BEGIN
  INSERT INTO leads(org_id,branch_id,contact_id,course_id,assigned_membership_id)
  VALUES(a,a,a,a,staff);
  RAISE EXCEPTION 'duplicate enquiry accepted';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 INSERT INTO tasks(org_id,lead_id,kind,due_at) VALUES(a,a,'Review enquiry',now());
 BEGIN
  INSERT INTO tasks(org_id,lead_id,kind,due_at) VALUES(a,a,'Discuss course',now());
  RAISE EXCEPTION 'two open next actions';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 INSERT INTO web_permissions(org_id,session_hash,lead_id,notice,purpose,channel,state,expires_at)
 SELECT a,s,a,'fixture','SERVICE_RESPONSE','WEB','GRANTED',now()+interval '1 hour' FROM unnest(ARRAY['one','two']) s;
 IF (SELECT count(*) FROM active_web_permissions)<>2 THEN RAISE EXCEPTION 'missing grants'; END IF;
 INSERT INTO web_permissions(org_id,session_hash,lead_id,notice,purpose,channel,state,expires_at)
 VALUES(a,'one',a,'fixture','SERVICE_RESPONSE','WEB','REVOKED',now()+interval '1 hour');
 IF (SELECT count(*) FROM active_web_permissions)<>1 THEN RAISE EXCEPTION 'session withdrawal scope'; END IF;
 INSERT INTO contact_stops(org_id,contact_id,recorded_by) VALUES(a,a,a);
 INSERT INTO web_permissions(org_id,session_hash,lead_id,notice,purpose,channel,state,expires_at)
 VALUES(a,'three',a,'fixture','SERVICE_RESPONSE','WEB','GRANTED',now()+interval '1 hour');
 IF EXISTS(SELECT FROM active_web_permissions) THEN RAISE EXCEPTION 'old or new grant bypassed stop'; END IF;
 INSERT INTO privacy_requests(org_id,lead_id,session_hash,kind) VALUES(a,a,'one','ACCESS');
 BEGIN
  INSERT INTO conversations(org_id,lead_id,session_hash) VALUES(a,b,'bad');
  RAISE EXCEPTION 'foreign lead bound to thread';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 INSERT INTO conversations(org_id,id,lead_id,session_hash) VALUES(a,a,a,'one');
 PERFORM set_config('app.actor_id',a::text,true);
 INSERT INTO inbox_state(org_id,conversation_id,actor_id,version,read_through,draft)
 VALUES(a,a,a,1,1,'private');
 IF NOT EXISTS(SELECT FROM inbox_state) THEN RAISE EXCEPTION 'missing personal state'; END IF;
 PERFORM set_config('app.actor_id',b::text,true);
 IF EXISTS(SELECT FROM inbox_state) THEN RAISE EXCEPTION 'private state visible to another actor'; END IF;
 BEGIN
  UPDATE inbox_state SET read_through=2 WHERE conversation_id=a;
  IF FOUND THEN RAISE EXCEPTION 'foreign read marker changed'; END IF;
 END;
 PERFORM set_config('app.actor_id',a::text,true);
 INSERT INTO thread_entries(org_id,conversation_id,version,kind,actor_id,command_key,fingerprint,encrypted_text)
 VALUES(a,a,1,'NOTE',a,gen_random_uuid(),'test','fixture');
 BEGIN
  UPDATE thread_entries SET kind='REPLY' WHERE conversation_id=a;
  RAISE EXCEPTION 'note modified';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 PERFORM set_config('app.org_id',b::text,true);
 IF EXISTS(SELECT FROM conversations) OR EXISTS(SELECT FROM thread_entries) THEN RAISE EXCEPTION 'foreign thread visible'; END IF;
 BEGIN
  INSERT INTO thread_entries(org_id,conversation_id,version,kind,actor_id,command_key,fingerprint,encrypted_text)
  VALUES(b,a,2,'NOTE',b,gen_random_uuid(),'test','fixture');
  RAISE EXCEPTION 'foreign note accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 IF EXISTS(SELECT FROM privacy_requests) OR EXISTS(SELECT FROM contact_stops) THEN RAISE EXCEPTION 'foreign privacy record'; END IF;
 BEGIN
  INSERT INTO privacy_requests(org_id,lead_id,session_hash,kind) VALUES(b,a,'fake','ACCESS');
  RAISE EXCEPTION 'foreign privacy lead accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 IF EXISTS(SELECT FROM leads) OR EXISTS(SELECT FROM tasks) THEN RAISE EXCEPTION 'foreign lead or task visible'; END IF;
END $$;
ROLLBACK;
