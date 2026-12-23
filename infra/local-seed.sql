BEGIN;
INSERT INTO admissions.organizations(org_id,slug,display_name,region,status)
VALUES ('aaaaaaaa-0000-4000-8000-000000000001','northstar','Northstar Skills Lab','IN','TRIAL');
INSERT INTO admissions.users(id,issuer,subject,verified_email,display_name)
VALUES ('11111111-1111-4111-8111-111111111111','http://127.0.0.1:58080/realms/orvex',
 '11111111-1111-4111-8111-111111111111','owner@example.invalid','Demo Owner');
INSERT INTO admissions.memberships(org_id,user_id,role,status)
VALUES ('aaaaaaaa-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111','OWNER','ACTIVE');
INSERT INTO admissions.branches(org_id,id,name,city)
VALUES ('aaaaaaaa-0000-4000-8000-000000000001','aaaaaaaa-1111-4111-8111-111111111111','Nashik Central','Nashik');
WITH staff AS (
 INSERT INTO admissions.users(issuer,subject,verified_email,display_name)
 SELECT 'fixture',n,n||'@example.invalid','Demo counsellor '||n FROM unnest(ARRAY['A','B']) n RETURNING id
)
INSERT INTO admissions.memberships(org_id,user_id,role,status)
SELECT 'aaaaaaaa-0000-4000-8000-000000000001',id,'COUNSELLOR','ACTIVE' FROM staff;
INSERT INTO admissions.branch_counsellors(org_id,branch_id,membership_id,label)
SELECT m.org_id,b.id,m.id,u.display_name FROM admissions.memberships m
JOIN admissions.users u ON u.id=m.user_id JOIN admissions.branches b ON b.org_id=m.org_id
WHERE m.role='COUNSELLOR' AND u.issuer='fixture' AND m.org_id='aaaaaaaa-0000-4000-8000-000000000001';
UPDATE admissions.users SET issuer='http://127.0.0.1:58080/realms/orvex',
 subject='22222222-2222-4222-8222-222222222222',verified_email='a@example.invalid'
 WHERE issuer='fixture' AND subject='A';
WITH service AS (
 INSERT INTO admissions.users(issuer,subject,verified_email,display_name)
 VALUES ('local-widget','northstar-site','intake@example.invalid','Northstar web intake') RETURNING id
)
INSERT INTO admissions.memberships(org_id,user_id,role,status)
SELECT 'aaaaaaaa-0000-4000-8000-000000000001',id,'WIDGET','ACTIVE' FROM service;
INSERT INTO admissions.users(id,issuer,subject,verified_email,display_name)
VALUES ('33333333-3333-4333-8333-333333333333','http://127.0.0.1:58080/realms/orvex','33333333-3333-4333-8333-333333333333','c@example.invalid','Demo counsellor C');
INSERT INTO admissions.memberships(org_id,user_id,role,status)
VALUES ('aaaaaaaa-0000-4000-8000-000000000001','33333333-3333-4333-8333-333333333333','COUNSELLOR','INVITED');
INSERT INTO admissions.organizations(org_id,slug,display_name,region,status)
VALUES ('bbbbbbbb-0000-4000-8000-000000000001','vertex','Vertex Career Studio','IN','TRIAL');
INSERT INTO admissions.branches(org_id,id,name,city)
VALUES ('bbbbbbbb-0000-4000-8000-000000000001','bbbbbbbb-1111-4111-8111-111111111111','Pune Central','Pune');
WITH service AS (
 INSERT INTO admissions.users(issuer,subject,verified_email,display_name)
 VALUES ('local-widget','vertex-site','vertex@example.invalid','Vertex web intake') RETURNING id
)
INSERT INTO admissions.memberships(org_id,user_id,role,status)
SELECT 'bbbbbbbb-0000-4000-8000-000000000001',id,'WIDGET','ACTIVE' FROM service;
COMMIT;
