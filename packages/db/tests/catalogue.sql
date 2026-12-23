-- Uses only the fictional organizations from isolation.sql.
BEGIN;
SET LOCAL ROLE orvex_app;
DO $$
DECLARE
 a uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
 b uuid := 'bbbbbbbb-0000-4000-8000-000000000001';
 course uuid := gen_random_uuid();
BEGIN
 PERFORM set_config('app.org_id',a::text,true);
 BEGIN
  INSERT INTO admissions.courses(org_id,branch_id,code,name) VALUES(a,b,'BAD','Foreign branch');
  RAISE EXCEPTION 'foreign branch accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 INSERT INTO admissions.courses(org_id,id,branch_id,code,name) VALUES(a,course,a,'TEST','Fiction');
 INSERT INTO admissions.course_versions(org_id,course_id,revision,title,description,price_paise,fee_terms,duration_hours,mode,language,prerequisites,refund_policy,valid_to)
 SELECT a,course,n,'Fiction','Demo',1025005,'Inclusive',48,'Online','English','None','Review',now()+delta
 FROM (VALUES(1,interval '-1 day'),(2,interval '1 day')) AS fixtures(n,delta);
 BEGIN
  UPDATE admissions.course_versions SET status='PUBLISHED',approved_by=a,approved_at=now(),valid_from=now() WHERE course_id=course AND revision=1;
  RAISE EXCEPTION 'expired revision published';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 UPDATE admissions.course_versions SET status='PUBLISHED',approved_by=a,approved_at=now(),valid_from=now() WHERE course_id=course AND revision=2;
 IF NOT FOUND THEN RAISE EXCEPTION 'valid publication failed'; END IF;
 BEGIN
  INSERT INTO admissions.batches(org_id,branch_id,course_id,course_version_id,mode,start_at,end_at,capacity)
  SELECT a,a,course,id,mode,now(),now()+interval '1 hour',5 FROM admissions.course_versions WHERE revision=1;
  RAISE EXCEPTION 'draft batch accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 BEGIN
  INSERT INTO admissions.batches(org_id,branch_id,course_id,course_version_id,mode,start_at,end_at,capacity)
  SELECT a,b,course,id,mode,now(),now()+interval '1 hour',5 FROM admissions.course_versions WHERE revision=2;
  RAISE EXCEPTION 'foreign branch batch accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 INSERT INTO admissions.batches(org_id,branch_id,course_id,course_version_id,mode,start_at,end_at,capacity)
 SELECT a,a,course,id,mode,now(),now()+interval '1 hour',5 FROM admissions.course_versions WHERE revision=2;
 UPDATE admissions.course_versions SET approved_at=now() WHERE course_id=course AND revision=2;
 IF FOUND THEN RAISE EXCEPTION 'published approval changed'; END IF;
 BEGIN
  UPDATE admissions.course_versions SET price_paise=0 WHERE course_id=course;
  RAISE EXCEPTION 'fee overwrite allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 PERFORM set_config('app.org_id',b::text,true);
 IF EXISTS (SELECT FROM admissions.batches) THEN RAISE EXCEPTION 'foreign batches visible'; END IF;
 IF EXISTS (SELECT FROM admissions.course_versions WHERE course_id=course)
 OR EXISTS (SELECT FROM admissions.courses WHERE id=course) THEN RAISE EXCEPTION 'foreign catalogue visible'; END IF;
END $$;
ROLLBACK;
