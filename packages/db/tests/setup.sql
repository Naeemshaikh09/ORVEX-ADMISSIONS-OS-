BEGIN;
SET LOCAL search_path=admissions,pg_catalog;
INSERT INTO users(issuer,subject,display_name,verified_email)
VALUES('fixture','invitee','Test invitee','test@example.invalid');
INSERT INTO memberships(org_id,user_id,role,status)
SELECT o.org_id,u.id,'COUNSELLOR','INVITED' FROM organizations o CROSS JOIN users u WHERE o.slug='northstar' AND u.subject='invitee';
INSERT INTO invitations(org_id,branch_id,membership_id,issued_by,token_hash,created_at,expires_at)
SELECT org_id,org_id,id,org_id,'fixture-token',now()-interval '2 days',now()-interval '1 day' FROM memberships WHERE status='INVITED';
SET LOCAL ROLE orvex_auth;
DO $$
BEGIN
 IF admissions.accept_invite('fixture-token','fixture','invitee','test@example.invalid',gen_random_uuid()) IS NOT NULL THEN RAISE EXCEPTION 'expired invitation accepted'; END IF;
END $$;
RESET ROLE;
UPDATE admissions.invitations SET expires_at=now()+interval '1 day',revoked_at=now();
SET LOCAL ROLE orvex_auth;
DO $$
BEGIN
 IF admissions.accept_invite('fixture-token','fixture','invitee','test@example.invalid',gen_random_uuid()) IS NOT NULL THEN RAISE EXCEPTION 'revoked invitation accepted'; END IF;
END $$;
RESET ROLE;
UPDATE admissions.invitations SET revoked_at=NULL;
SET LOCAL ROLE orvex_auth;
DO $$
BEGIN
 IF admissions.accept_invite('fixture-token','fixture','invitee','wrong@example.invalid',gen_random_uuid()) IS NOT NULL THEN RAISE EXCEPTION 'wrong email accepted'; END IF;
 IF admissions.accept_invite('fixture-token','fixture','other','test@example.invalid',gen_random_uuid()) IS NOT NULL THEN RAISE EXCEPTION 'wrong subject accepted'; END IF;
 IF admissions.accept_invite('fixture-token','fixture','invitee','test@example.invalid',gen_random_uuid()) IS NULL THEN RAISE EXCEPTION 'valid invitation rejected'; END IF;
 IF admissions.accept_invite('fixture-token','fixture','invitee','test@example.invalid',gen_random_uuid()) IS NOT NULL THEN RAISE EXCEPTION 'replay'; END IF;
END $$;
ROLLBACK;
