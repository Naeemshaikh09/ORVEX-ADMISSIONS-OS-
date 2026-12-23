BEGIN;
SET LOCAL search_path=admissions,pg_catalog;
CREATE TABLE invitations (
 org_id uuid NOT NULL, id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 branch_id uuid NOT NULL, membership_id uuid NOT NULL, token_hash text NOT NULL UNIQUE,
 issued_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '24 hours',
 accepted_at timestamptz, revoked_at timestamptz, version integer NOT NULL DEFAULT 1,
 UNIQUE(org_id,id), CHECK(expires_at>created_at), CHECK(accepted_at IS NULL OR revoked_at IS NULL),
 FOREIGN KEY(org_id,branch_id) REFERENCES branches(org_id,id),
 FOREIGN KEY(org_id,membership_id) REFERENCES memberships(org_id,id),
 FOREIGN KEY(org_id,issued_by) REFERENCES memberships(org_id,user_id)
);
CREATE UNIQUE INDEX one_pending_invite ON invitations(org_id,membership_id)
 WHERE accepted_at IS NULL AND revoked_at IS NULL;
CREATE TABLE setup_commands (
 org_id uuid NOT NULL,actor_id uuid NOT NULL,command_key uuid NOT NULL,
 fingerprint text NOT NULL,object_id uuid NOT NULL,result_version integer NOT NULL,
 PRIMARY KEY(org_id,actor_id,command_key),
 FOREIGN KEY(org_id,actor_id) REFERENCES memberships(org_id,user_id)
);
DO $$
DECLARE rel text;
BEGIN
 FOREACH rel IN ARRAY ARRAY['invitations','setup_commands'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',rel);
  EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',rel);
  EXECUTE format($p$CREATE POLICY tenant ON %I TO orvex_app
   USING(org_id=nullif(current_setting('app.org_id',true),'')::uuid)
   WITH CHECK(org_id=nullif(current_setting('app.org_id',true),'')::uuid)$p$,rel);
 END LOOP;
END $$;
GRANT SELECT,INSERT ON setup_commands,invitations TO orvex_app;
GRANT UPDATE(revoked_at,version) ON invitations TO orvex_app;
GRANT INSERT(name,city,org_id,opening_hours),UPDATE(opening_hours,version,updated_at) ON branches TO orvex_app;

-- Only this narrow function may activate the pre-provisioned local counsellor.
GRANT CREATE ON SCHEMA admissions TO orvex_resolver;
GRANT SELECT ON invitations,branches,memberships TO orvex_resolver;
GRANT SELECT(verified_email) ON users TO orvex_resolver;
GRANT UPDATE(accepted_at,version) ON invitations TO orvex_resolver;
GRANT UPDATE(status,version,updated_at,permissions_revision) ON memberships TO orvex_resolver;
GRANT INSERT ON branch_counsellors,audit_events,outbox_events TO orvex_resolver;
CREATE POLICY invite_lookup ON invitations FOR SELECT TO orvex_resolver USING(true);
CREATE POLICY invite_accept ON invitations FOR UPDATE TO orvex_resolver
 USING(accepted_at IS NULL AND revoked_at IS NULL AND expires_at>statement_timestamp())
 WITH CHECK(accepted_at IS NOT NULL AND revoked_at IS NULL);
CREATE POLICY invite_branch ON branches FOR SELECT TO orvex_resolver USING(archived_at IS NULL);
CREATE POLICY invite_activate ON memberships FOR UPDATE TO orvex_resolver
 USING(status='INVITED' AND role='COUNSELLOR') WITH CHECK(status='ACTIVE' AND role='COUNSELLOR');
CREATE POLICY invite_staff ON branch_counsellors FOR INSERT TO orvex_resolver WITH CHECK(true);
CREATE POLICY invite_audit ON audit_events FOR INSERT TO orvex_resolver WITH CHECK(true);
CREATE POLICY invite_event ON outbox_events FOR INSERT TO orvex_resolver WITH CHECK(true);
CREATE FUNCTION admissions.accept_invite(text,text,text,text,uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER STRICT SET search_path=pg_catalog,pg_temp AS $$
DECLARE item admissions.invitations%ROWTYPE; actor uuid;
BEGIN
 SELECT i.* INTO item FROM admissions.invitations i
 JOIN admissions.memberships m ON m.org_id=i.org_id AND m.id=i.membership_id
 JOIN admissions.users u ON u.id=m.user_id
 JOIN admissions.organizations o ON o.org_id=i.org_id
 JOIN admissions.branches b ON b.org_id=i.org_id AND b.id=i.branch_id
 WHERE i.token_hash=$1 AND i.revoked_at IS NULL AND i.accepted_at IS NULL AND i.expires_at>clock_timestamp()
 AND u.issuer=$2 AND u.subject=$3 AND u.verified_email=$4 AND u.disabled_at IS NULL
 AND m.status='INVITED' AND m.role='COUNSELLOR' AND o.slug='northstar' AND o.status IN ('TRIAL','ACTIVE')
 AND b.archived_at IS NULL FOR UPDATE OF i,m;
 IF NOT FOUND OR item.expires_at<=clock_timestamp() THEN RETURN NULL; END IF;
 UPDATE admissions.invitations SET accepted_at=now(),version=version+1 WHERE id=item.id;
 UPDATE admissions.memberships SET status='ACTIVE',permissions_revision=permissions_revision+1,updated_at=now(),version=version+1
 WHERE org_id=item.org_id AND id=item.membership_id AND status='INVITED' RETURNING user_id INTO STRICT actor;
 INSERT INTO admissions.branch_counsellors VALUES(item.org_id,item.branch_id,item.membership_id,'Demo counsellor C');
 INSERT INTO admissions.audit_events(org_id,branch_id,actor_kind,actor_id,action,object_type,object_id,result,correlation_id)
 VALUES(item.org_id,item.branch_id,'STAFF',actor,'invitation.accepted','invitation',item.id,'OK',$5);
 INSERT INTO admissions.outbox_events(org_id,event_type,schema_version,aggregate_type,aggregate_id,aggregate_version,actor_ref,correlation_id)
 VALUES(item.org_id,'invitation.accepted.v1',1,'invitation',item.id,item.version+1,actor,$5);
 RETURN actor;
END $$;
ALTER FUNCTION admissions.accept_invite(text,text,text,text,uuid) OWNER TO orvex_resolver;
REVOKE CREATE ON SCHEMA admissions FROM orvex_resolver;
REVOKE ALL ON FUNCTION admissions.accept_invite(text,text,text,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admissions.accept_invite(text,text,text,text,uuid) TO orvex_auth;
COMMIT;
