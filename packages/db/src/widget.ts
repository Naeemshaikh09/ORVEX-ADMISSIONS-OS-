import type { Pool, PoolClient } from "pg";
import { withMembership } from "./membership.js";
import { writeLead, courseSql, staffSql, lockContact } from "./leads.js";
import { privacyIntake } from "../../runtime/src/privacy.js";
import { privacyEvent } from "./privacy.js";
import { webRequest } from "../../runtime/src/leads.js";
import type { Site } from "./widget-sites.js";
import { inbound } from "./inbox.js";
import { visitorMessage, wantsStop } from "../../runtime/src/inbox.js";
import { openThread, webReplies } from "./inbox.js";

type Member = { org_id: string; actor_id: string; member_role: string };
function scoped<T>(
	pool: Pool,
	site: Site,
	work: (db: PoolClient, m: Member) => Promise<T>,
) {
	return withMembership(
		pool,
		{ issuer: "local-widget", subject: site.subject },
		site.slug,
		async (db, m) => {
			if (m.member_role !== "WIDGET") throw Error("NOT_FOUND");
			return work(db, m);
		},
		"command",
	);
}
export function publicCourses(pool: Pool, site: Site) {
	return scoped(
		pool,
		site,
		async (db) =>
			(
				await db.query<{
					id: string;
					name: string;
					revision: string;
					price: string;
					terms: string;
				}>(
					`
 SELECT p.id,p.name,v.id AS revision,v.price_paise::text AS price,v.fee_terms AS terms
 FROM (${courseSql}) p JOIN admissions.courses c ON p.id=c.id
 JOIN admissions.course_versions v ON v.org_id=c.org_id AND v.id=c.current_published_version_id
 WHERE p.branch=$1 AND EXISTS(SELECT FROM (${staffSql}) s WHERE s.branch=p.branch) ORDER BY p.name`,
					[site.branch],
				)
			).rows,
	);
}
export interface Visit {
	site: Site;
	hash: string;
	expires: number;
	key: string;
	courses: Map<string, string>;
}
export function processVisit(
	pool: Pool,
	visit: Visit,
	body: unknown,
	withdraw: boolean,
	request: string,
) {
	return scoped(pool, visit.site, async (db, m) => {
		await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,1))", [
			visit.hash,
		]);
		if (visit.expires <= Date.now()) throw Error("EXPIRED");
		const previous = (
			await db.query<{ lead_id: string; state: string }>(
				"SELECT lead_id,state FROM admissions.web_permissions WHERE session_hash=$1 ORDER BY state DESC LIMIT 1",
				[visit.hash],
			)
		).rows[0];
		let id: string;
		if (withdraw) {
			if (!previous) throw Error("INVALID");
			if (previous.state === "REVOKED") return;
			id = previous.lead_id;
		} else {
			if (previous) throw Error("USED");
			const parsed = webRequest.safeParse(body);
			if (!parsed.success) throw Error("INVALID");
			const { course, contact } = parsed.data;
			const revision = visit.courses.get(course);
			if (!revision) throw Error("NOT_FOUND");
			const route = (
				await db.query<{ owner: string; due: string }>(
					`
 SELECT s.id AS owner,to_char((now()+interval '1 hour') AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD"T"HH24:MI') AS due
 FROM admissions.courses c JOIN (${staffSql}) s ON s.branch=c.branch_id
 WHERE c.id=$1 AND c.current_published_version_id=$2 AND c.branch_id=$3 ORDER BY s.label,s.id LIMIT 1 FOR UPDATE OF c`,
					[course, revision, visit.site.branch],
				)
			).rows[0];
			if (!route) throw Error("NOT_FOUND");
			const lead = await writeLead(
				db,
				m,
				{
					action: "create",
					adult: true,
					contact,
					course,
					owner: route.owner,
					kind: "Review enquiry",
					due: route.due,
				},
				visit.key,
				request,
			);
			id = lead.id;
		}
		await lockContact(db, id);
		const stopped = await db.query(
			"SELECT 1 FROM admissions.contact_stops s JOIN admissions.leads l ON l.org_id=s.org_id AND l.contact_id=s.contact_id WHERE l.id=$1",
			[id],
		);
		const state = withdraw || stopped.rowCount ? "REVOKED" : "GRANTED";
		if (!withdraw) await openThread(db, m, id, visit.hash, visit.key, request);
		await db.query(
			"INSERT INTO admissions.web_permissions(org_id,session_hash,lead_id,notice,purpose,channel,state,expires_at) VALUES($1,$2,$3,'web-demo-v1','SERVICE_RESPONSE','WEB',$4,$5)",
			[m.org_id, visit.hash, id, state, new Date(visit.expires)],
		);
		const action = withdraw
			? "consent.revoked"
			: stopped.rowCount
				? "consent.blocked"
				: "consent.granted";
		await db.query(
			"INSERT INTO admissions.audit_events(org_id,actor_kind,actor_id,action,object_type,object_id,result,correlation_id) VALUES($1,'WIDGET',$2,$3,'web_permission',$4,'OK',$5)",
			[m.org_id, m.actor_id, action, visit.key, request],
		);
		await db.query(
			"INSERT INTO admissions.outbox_events(org_id,event_type,schema_version,aggregate_type,aggregate_id,aggregate_version,actor_ref,correlation_id) VALUES($1,$2,1,'web_permission',$3,$4,$5,$6)",
			[
				m.org_id,
				`${action}.v1`,
				visit.key,
				withdraw ? 2 : 1,
				m.actor_id,
				request,
			],
		);
	});
}

export async function submitMessage(
	pool: Pool,
	visit: Visit,
	body: unknown,
	request: string,
) {
	const input = visitorMessage.safeParse(body);
	if (!input.success) throw Error("INVALID");
	if (wantsStop(input.data.text)) {
		await processVisit(pool, visit, {}, true, request);
		return { withdrawn: true };
	}
	await scoped(pool, visit.site, (db, m) =>
		inbound(
			db,
			m,
			visit.hash,
			visit.site.branch,
			input.data.commandId,
			input.data.text,
			request,
		),
	);
	return { withdrawn: false };
}
export function visitorMessages(pool: Pool, visit: Visit) {
	return scoped(pool, visit.site, (db, m) =>
		webReplies(db, m, visit.hash, visit.site.branch),
	);
}
export async function requestPrivacy(
	pool: Pool,
	visit: Visit,
	body: unknown,
	request: string,
) {
	const parsed = privacyIntake.safeParse(body);
	if (!parsed.success) throw Error("INVALID");
	return scoped(pool, visit.site, async (db, m) => {
		await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,1))", [
			visit.hash,
		]);
		if (visit.expires <= Date.now()) throw Error("EXPIRED");
		const session = await db.query<{ lead_id: string }>(
			"SELECT lead_id FROM admissions.web_permissions WHERE session_hash=$1 AND expires_at>statement_timestamp() LIMIT 1",
			[visit.hash],
		);
		if (!session.rows[0]) throw Error("INVALID");
		const args = [
			m.org_id,
			session.rows[0].lead_id,
			visit.hash,
			parsed.data.kind,
		];
		const created = await db.query<{ id: string }>(
			"INSERT INTO admissions.privacy_requests(org_id,lead_id,session_hash,kind) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id",
			args,
		);
		if (created.rows[0])
			await privacyEvent(db, m, created.rows[0].id, 1, request);
	});
}
