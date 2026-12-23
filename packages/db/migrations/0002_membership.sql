BEGIN;
CREATE ROLE orvex_resolver NOLOGIN NOBYPASSRLS;
GRANT USAGE, CREATE ON SCHEMA admissions TO orvex_resolver;
GRANT SELECT (id,issuer,subject,disabled_at) ON admissions.users TO orvex_resolver;
GRANT SELECT (org_id,slug,status) ON admissions.organizations TO orvex_resolver;
GRANT SELECT (org_id,user_id,status,role) ON admissions.memberships TO orvex_resolver;
CREATE POLICY resolve_org ON admissions.organizations FOR SELECT TO orvex_resolver USING (true);
CREATE POLICY resolve_member ON admissions.memberships FOR SELECT TO orvex_resolver USING (true);

CREATE FUNCTION admissions.resolve_member(text,text,text)
RETURNS TABLE (org_id uuid, actor_id uuid, member_role text)
LANGUAGE sql STABLE STRICT SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
  SELECT o.org_id, u.id, m.role
  FROM admissions.users u
  JOIN admissions.memberships m ON m.user_id = u.id
  JOIN admissions.organizations o ON o.org_id = m.org_id
  WHERE u.issuer = $1 AND u.subject = $2 AND o.slug = $3
    AND u.disabled_at IS NULL AND m.status = 'ACTIVE' AND o.status <> 'CLOSED'
$$;
ALTER FUNCTION admissions.resolve_member(text,text,text) OWNER TO orvex_resolver;
REVOKE CREATE ON SCHEMA admissions FROM orvex_resolver;
REVOKE ALL ON FUNCTION admissions.resolve_member(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admissions.resolve_member(text,text,text) TO orvex_app;
COMMIT;
