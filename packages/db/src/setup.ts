import { createHash, createHmac } from "node:crypto";
import type { PoolClient } from "pg";
import { setupCommand, setupState } from "../../runtime/src/setup.js";
import { keySchema } from "../../runtime/src/catalogue.js";
type Member = { org_id: string; actor_id: string; member_role: string };
const hash = (value: string) =>
	createHash("sha256").update(value).digest("hex");
export async function readSetup(db: PoolClient, m: Member) {
	if (m.member_role !== "OWNER") throw Error("FORBIDDEN");
	const team =
		await db.query(`SELECT m.id,m.version,m.status,min(s.label) AS label,string_agg(b.name,', ' ORDER BY b.name) AS branches,
 (SELECT count(*)::int FROM admissions.leads l WHERE l.org_id=m.org_id AND l.assigned_membership_id=m.id AND l.stage NOT IN ('LOST','DISQUALIFIED')) AS open
 FROM admissions.memberships m JOIN admissions.branch_counsellors s ON s.org_id=m.org_id AND s.membership_id=m.id JOIN admissions.branches b ON b.org_id=s.org_id AND b.id=s.branch_id
 WHERE m.role='COUNSELLOR' AND m.status IN ('ACTIVE','REVOKED') GROUP BY m.id ORDER BY label`);
	const archived = await db.query<{ name: string }>(
		"SELECT name FROM admissions.branches WHERE archived_at IS NOT NULL ORDER BY name",
	);
	const org = (
		await db.query(
			"SELECT display_name AS name FROM admissions.organizations WHERE org_id=$1",
			[m.org_id],
		)
	).rows[0];
	const branches = await db.query(
		`SELECT id,name,city,version,opening_hours->>'opens' AS opens,opening_hours->>'closes' AS closes FROM admissions.branches WHERE archived_at IS NULL ORDER BY created_at,id`,
	);
	const invitations =
		await db.query(`SELECT i.id,i.version,b.name AS branch,to_char(i.expires_at AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD HH24:MI') AS expires,
 CASE WHEN accepted_at IS NOT NULL THEN 'Accepted' WHEN revoked_at IS NOT NULL THEN 'Revoked' WHEN expires_at<=now() THEN 'Expired' ELSE 'Pending' END AS status
 FROM admissions.invitations i JOIN admissions.branches b ON b.org_id=i.org_id AND b.id=i.branch_id ORDER BY i.created_at DESC LIMIT 20`);
	const count = await db.query(
		`SELECT count(*)::int AS total FROM admissions.courses c JOIN admissions.course_versions v ON v.org_id=c.org_id AND v.id=c.current_published_version_id WHERE c.active AND v.valid_to>now() AND v.status='PUBLISHED'`,
	);
	return setupState.parse({
		team: team.rows,
		archived: archived.rows.map((b) => b.name),
		name: org.name,
		branches: branches.rows,
		invitations: invitations.rows,
		published: count.rows[0].total,
	});
}
export async function writeSetup(
	db: PoolClient,
	m: Member,
	body: unknown,
	key: string,
	etag: string | undefined,
	request: string,
) {
	if (m.member_role !== "OWNER") throw Error("FORBIDDEN");
	const parsed = setupCommand.safeParse(body);
	if (!parsed.success || !keySchema.safeParse(key).success)
		throw Error("BAD_SETUP");
	const input = parsed.data;
	if (input.action !== "create" && !/^"[1-9]\d{0,8}"$/.test(etag ?? ""))
		throw Error("BAD_SETUP");
	const org = m.org_id;
	if (
		!(
			await db.query(
				"SELECT 1 FROM admissions.organizations WHERE org_id=$1 AND status IN ('TRIAL','ACTIVE')",
				[org],
			)
		).rowCount
	)
		throw Error("FORBIDDEN");
	const fingerprint = hash(JSON.stringify([input, etag]));
	await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,2))", [org]);
	const previous = (
		await db.query(
			"SELECT fingerprint,object_id AS id,result_version AS version FROM admissions.setup_commands WHERE actor_id=$1 AND command_key=$2",
			[m.actor_id, key],
		)
	).rows[0];
	const secret = process.env.ORVEX_CONTACT_KEY;
	if (!secret || secret.length < 32) throw Error("CONTACT_KEY");
	const code =
		input.action === "invite"
			? createHmac("sha256", secret)
					.update(`invitation:${org}:${m.actor_id}:${key}`)
					.digest("base64url")
			: undefined;
	if (previous) {
		if (previous.fingerprint !== fingerprint) throw Error("CONFLICT");
		return { id: previous.id, version: previous.version, code };
	}
	const version = Number(etag?.slice(1, -1));
	const hours =
		"opens" in input
			? JSON.stringify({ opens: input.opens, closes: input.closes })
			: null;
	type Row = { id: string; version: number; branch: string | null };
	let row: Row | undefined;
	if (input.action === "create") {
		row = (
			await db.query<Row>(
				"INSERT INTO admissions.branches(org_id,name,city,opening_hours) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id,version,id AS branch",
				[org, input.name, input.city, hours],
			)
		).rows[0];
	} else if (input.action === "remove") {
		const member = (
			await db.query(
				"SELECT id,status,version FROM admissions.memberships WHERE id=$1 AND role='COUNSELLOR'",
				[input.id],
			)
		).rows[0];
		if (!member) throw Error("NOT_FOUND");
		row = (
			await db.query<Row>(
				"UPDATE admissions.memberships SET status='REVOKED',version=version+1,permissions_revision=permissions_revision+1,updated_at=now() WHERE id=$1 AND version=$2 AND role='COUNSELLOR' AND status='ACTIVE' RETURNING id,version,NULL::uuid AS branch",
				[input.id, version],
			)
		).rows[0];
	} else if (input.action === "revoke") {
		row = (
			await db.query<Row>(
				"UPDATE admissions.invitations SET revoked_at=now(),version=version+1 WHERE id=$1 AND version=$2 AND revoked_at IS NULL AND accepted_at IS NULL RETURNING id,version,branch_id AS branch",
				[input.id, version],
			)
		).rows[0];
		if (
			!row &&
			!(
				await db.query("SELECT id FROM admissions.invitations WHERE id=$1", [
					input.id,
				])
			).rowCount
		)
			throw Error("NOT_FOUND");
	} else {
		const branch = (
			await db.query(
				"SELECT version FROM admissions.branches WHERE id=$1 AND archived_at IS NULL FOR UPDATE",
				[input.id],
			)
		).rows[0];
		if (!branch) throw Error("NOT_FOUND");
		if (branch.version !== version) throw Error("SETUP_CONFLICT");
		if (input.action === "archive") {
			const blocked = await db.query(
				`SELECT 1 WHERE
		 NOT EXISTS(SELECT FROM admissions.branches WHERE id<>$1 AND archived_at IS NULL)
		 OR EXISTS(SELECT FROM admissions.courses WHERE branch_id=$1 AND active)
		 OR EXISTS(SELECT FROM admissions.leads WHERE branch_id=$1 AND stage NOT IN ('LOST','DISQUALIFIED'))
		 OR EXISTS(SELECT FROM admissions.invitations WHERE branch_id=$1 AND revoked_at IS NULL AND accepted_at IS NULL)
		 OR EXISTS(SELECT FROM admissions.branch_counsellors s JOIN admissions.memberships m ON m.org_id=s.org_id AND m.id=s.membership_id WHERE s.branch_id=$1 AND m.status='ACTIVE')`,
				[input.id],
			);
			if (blocked.rowCount) throw Error("BRANCH_IN_USE");
			row = (
				await db.query<Row>(
					"UPDATE admissions.branches SET archived_at=now(),version=version+1,updated_at=now() WHERE id=$1 RETURNING id,version,id AS branch",
					[input.id],
				)
			).rows[0];
		} else if (input.action === "hours") {
			row = (
				await db.query<Row>(
					"UPDATE admissions.branches SET opening_hours=$1,version=version+1,updated_at=now() WHERE id=$2 RETURNING id,version,id AS branch",
					[hours, input.id],
				)
			).rows[0];
		} else if (code) {
			row = (
				await db.query<Row>(
					`INSERT INTO admissions.invitations(org_id,branch_id,membership_id,issued_by,token_hash)
 SELECT org_id,$1,id,$2,$3 FROM admissions.memberships WHERE user_id='33333333-3333-4333-8333-333333333333' AND status='INVITED' AND role='COUNSELLOR'
 ON CONFLICT DO NOTHING RETURNING id,version,branch_id AS branch`,
					[input.id, m.actor_id, hash(code)],
				)
			).rows[0];
		}
	}
	if (!row) throw Error("SETUP_CONFLICT");
	const kind =
		input.action === "remove"
			? "membership"
			: input.action === "create" ||
					input.action === "hours" ||
					input.action === "archive"
				? "branch"
				: "invitation";
	const action = {
		create: "branch.created",
		hours: "branch.updated",
		invite: "invitation.created",
		revoke: "invitation.revoked",
		remove: "membership.revoked",
		archive: "branch.archived",
	}[input.action];
	await db.query(
		"INSERT INTO admissions.setup_commands VALUES($1,$2,$3,$4,$5,$6)",
		[org, m.actor_id, key, fingerprint, row.id, row.version],
	);
	await db.query(
		"INSERT INTO admissions.audit_events(org_id,branch_id,actor_kind,actor_id,action,object_type,object_id,result,correlation_id) VALUES($1,$2,'STAFF',$3,$4,$5,$6,'OK',$7)",
		[org, row.branch, m.actor_id, action, kind, row.id, request],
	);
	await db.query(
		"INSERT INTO admissions.outbox_events(org_id,event_type,schema_version,aggregate_type,aggregate_id,aggregate_version,actor_ref,correlation_id) VALUES($1,$2,1,$3,$4,$5,$6,$7)",
		[org, `${action}.v1`, kind, row.id, row.version, m.actor_id, request],
	);
	return { id: row.id, version: row.version, code };
}
