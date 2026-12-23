BEGIN;
CREATE ROLE orvex_auth NOLOGIN NOBYPASSRLS;
GRANT USAGE ON SCHEMA admissions TO orvex_auth;
CREATE TABLE admissions.sessions (
  session_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES admissions.users(id),
  csrf_hash text NOT NULL,
  auth_time timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  mfa_verified_at timestamptz
);
CREATE INDEX sessions_expiry ON admissions.sessions(expires_at);
GRANT INSERT(session_hash,user_id,csrf_hash,expires_at), SELECT(session_hash,csrf_hash),
  UPDATE(revoked_at) ON admissions.sessions TO orvex_auth;
CREATE FUNCTION admissions.session_identity(text)
RETURNS TABLE(issuer text,subject text,csrf_hash text)
LANGUAGE sql STABLE STRICT SECURITY DEFINER SET search_path=pg_catalog,pg_temp
AS $$
 SELECT u.issuer,u.subject,s.csrf_hash
 FROM admissions.sessions s JOIN admissions.users u ON u.id=s.user_id
 WHERE s.session_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>now()
 AND u.disabled_at IS NULL
$$;
GRANT CREATE ON SCHEMA admissions TO orvex_resolver;
GRANT SELECT ON admissions.sessions TO orvex_resolver;
ALTER FUNCTION admissions.session_identity(text) OWNER TO orvex_resolver;
REVOKE CREATE ON SCHEMA admissions FROM orvex_resolver;
REVOKE ALL ON FUNCTION admissions.session_identity(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admissions.session_identity(text) TO orvex_auth;
COMMIT;
