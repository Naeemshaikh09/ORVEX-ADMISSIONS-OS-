import type { PoolClient } from "pg";
import { keySchema } from "../../runtime/src/catalogue.js";
import { privacyReview } from "../../runtime/src/privacy.js";
type Member = { member_role: string; actor_id: string; org_id: string };
export async function privacyEvent(
	db: PoolClient,
	m: Member,
	id: string,
	version: number,
	request: string,
) {
	const action = version === 1 ? "privacy.requested" : "privacy.review_started";
	await db.query(
		"INSERT INTO admissions.audit_events(org_id,actor_kind,actor_id,action,object_type,object_id,result,correlation_id) VALUES($1,$2,$3,$4,'privacy_request',$5,'OK',$6)",
		[
			m.org_id,
			m.member_role === "WIDGET" ? "WIDGET" : "STAFF",
			m.actor_id,
			action,
			id,
			request,
		],
	);
	await db.query(
		"INSERT INTO admissions.outbox_events(org_id,event_type,schema_version,aggregate_type,aggregate_id,aggregate_version,actor_ref,correlation_id) VALUES($1,$2,1,'privacy_request',$3,$4,$5,$6)",
		[m.org_id, `${action}.v1`, id, version, m.actor_id, request],
	);
}
export async function listPrivacy(db: PoolClient, m: Member) {
	if (m.member_role !== "OWNER") throw Error("FORBIDDEN");
	return (
		await db.query(
			"SELECT id,lead_id AS lead,version,kind,created_at AS created,review_at AS reviewed FROM admissions.privacy_requests ORDER BY review_at IS NOT NULL,created_at,id LIMIT 50",
		)
	).rows;
}
export async function startReview(
	db: PoolClient,
	m: Member,
	id: string,
	body: unknown,
	key: string,
	etag: string | undefined,
	request: string,
) {
	if (m.member_role !== "OWNER") throw Error("FORBIDDEN");
	if (
		!privacyReview.safeParse(body).success ||
		!keySchema.safeParse(key).success ||
		!keySchema.safeParse(id).success
	)
		throw Error("BAD_PRIVACY");
	await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,4))", [key]);
	const current = (
		await db.query(
			"SELECT version,reviewer,command_key FROM admissions.privacy_requests WHERE id=$1 FOR UPDATE",
			[id],
		)
	).rows[0];
	if (!current) throw Error("NOT_FOUND");
	if (etag !== '"1"') throw Error("STALE_PRIVACY");
	if (current.reviewer === m.actor_id && current.command_key === key)
		return { id, version: 2 };
	if (current.version !== 1) throw Error("STALE_PRIVACY");
	if (
		(
			await db.query(
				"SELECT FROM admissions.privacy_requests WHERE reviewer=$1 AND command_key=$2",
				[m.actor_id, key],
			)
		).rowCount
	)
		throw Error("CONFLICT");
	await db.query(
		"UPDATE admissions.privacy_requests SET reviewer=$2,review_at=now(),command_key=$3,version=2 WHERE id=$1",
		[id, m.actor_id, key],
	);
	await privacyEvent(db, m, id, 2, request);
	return { id, version: 2 };
}
