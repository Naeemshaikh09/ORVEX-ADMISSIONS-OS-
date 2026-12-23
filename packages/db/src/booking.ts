import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { schedule, hold, confirm } from "../../runtime/src/booking.js";
import { keySchema } from "../../runtime/src/catalogue.js";
import { courseSql, masked, secrets, lockContact } from "./leads.js";
type Member = { org_id: string; actor_id: string; member_role: string };
type Result = { id: string; version: number };
type Operation = "schedule" | "hold" | "confirm";
function owner(m: Member) {
	if (m.member_role !== "OWNER") throw Error("FORBIDDEN");
}
export async function calendar(db: PoolClient, m: Member) {
	owner(m);
	const { cipher } = secrets(m);
	const courses = await db.query(
		`SELECT id,name FROM (${courseSql}) q ORDER BY name`,
	);
	const eligible =
		await db.query(`SELECT l.id,l.version,l.course_id AS "courseId",i.encrypted_value,l.contact_id
 FROM admissions.leads l JOIN admissions.contact_identities i USING(org_id,contact_id)
 WHERE l.stage='QUALIFIED' AND NOT EXISTS(SELECT FROM admissions.bookings x WHERE x.lead_id=l.id AND
 (x.status='CONFIRMED' OR (x.status='HELD' AND x.hold_expires_at>statement_timestamp()))) ORDER BY l.id`);
	const sessions =
		await db.query(`SELECT s.id,s.version,s.course_id AS "courseId",c.name AS course,b.name AS branch,r.name AS room,
 s.starts_at AS start,s.ends_at AS "end",s.capacity,
 COALESCE((SELECT json_agg(json_build_object('id',x.id,'version',x.version,'leadId',x.lead_id,'status',x.status,'expires',x.hold_expires_at) ORDER BY x.created_at)
 FROM admissions.bookings x WHERE x.org_id=s.org_id AND x.session_id=s.id AND (x.status IN ('CONFIRMED','ATTENDED') OR (x.status='HELD' AND x.hold_expires_at>statement_timestamp()))),'[]') AS seats
 FROM admissions.demo_sessions s JOIN admissions.resources r ON r.org_id=s.org_id AND r.id=s.resource_id
 JOIN admissions.branches b ON b.org_id=s.org_id AND b.id=s.branch_id
 JOIN admissions.courses c ON c.org_id=s.org_id AND c.id=s.course_id
 WHERE s.status='OPEN' AND b.archived_at IS NULL ORDER BY s.starts_at,s.id`);
	return {
		asOf: new Date(),
		courses: courses.rows,
		sessions: sessions.rows,
		eligible: eligible.rows.map(({ encrypted_value, contact_id, ...l }) => ({
			...l,
			label: `${masked(cipher, encrypted_value, contact_id)} · ${l.id.slice(0, 8)}`,
		})),
	};
}

export async function book(
	db: PoolClient,
	m: Member,
	op: Operation,
	body: unknown,
	key: string,
	etag: string | undefined,
	request: string,
	bookingId?: string,
): Promise<Result> {
	owner(m);
	const parsed = (
		op === "schedule" ? schedule : op === "hold" ? hold : confirm
	).safeParse(body);
	if (
		!parsed.success ||
		!keySchema.safeParse(key).success ||
		(op === "confirm" && !keySchema.safeParse(bookingId).success) ||
		(op !== "schedule" && !/^"[1-9]\d*"$/.test(etag ?? ""))
	)
		throw Error("INVALID_BOOKING");
	const input = parsed.data;
	const org = m.org_id;
	const fingerprint = createHash("sha256")
		.update(JSON.stringify([op, input, etag, bookingId]))
		.digest("hex");
	await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,6))", [
		`${org}:${m.actor_id}:${key}`,
	]);
	const replay = (
		await db.query(
			"SELECT object_id AS id,result_version AS version,fingerprint FROM admissions.booking_commands WHERE actor_id=$1 AND command_key=$2",
			[m.actor_id, key],
		)
	).rows[0];
	if (replay) {
		if (replay.fingerprint !== fingerprint) throw Error("CONFLICT");
		return { id: replay.id, version: replay.version };
	}
	if (
		!(
			await db.query(
				"SELECT FROM admissions.organizations WHERE status IN ('TRIAL','ACTIVE') AND org_id=$1",
				[org],
			)
		).rowCount
	)
		throw Error("FORBIDDEN");
	async function record(
		branch: string,
		object: Result,
		kind: string,
		event: string,
	) {
		await db.query(
			"INSERT INTO admissions.audit_events(org_id,branch_id,actor_kind,actor_id,action,object_type,object_id,result,correlation_id) VALUES($1,$2,'STAFF',$3,$4,$5,$6,'OK',$7)",
			[org, branch, m.actor_id, event, kind, object.id, request],
		);
		await db.query(
			"INSERT INTO admissions.outbox_events(org_id,event_type,schema_version,aggregate_type,aggregate_id,aggregate_version,actor_ref,correlation_id) VALUES($1,$2,1,$3,$4,$5,$6,$7)",
			[
				org,
				`${event}.v1`,
				kind,
				object.id,
				object.version,
				m.actor_id,
				request,
			],
		);
	}
	let result: Result;
	if ("room" in input) {
		const course = (
			await db.query(`${courseSql} AND c.id=$1 FOR SHARE OF c,b`, [
				input.courseId,
			])
		).rows[0];
		if (!course) throw Error("NOT_FOUND");
		const start = `${input.start}:00+05:30`,
			end = `${input.end}:00+05:30`;
		const room = [org, course.branch, input.room];
		await db.query(
			"INSERT INTO admissions.resources(org_id,branch_id,name) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
			room,
		);
		const created = await db.query<Result>(
			`INSERT INTO admissions.demo_sessions(org_id,branch_id,resource_id,course_id,starts_at,ends_at,capacity)
 SELECT org_id,branch_id,id,$4,$5::timestamptz,$6,$7 FROM admissions.resources
 WHERE org_id=$1 AND branch_id=$2 AND lower(name)=lower($3) AND $5::timestamptz>clock_timestamp() RETURNING id,version`,
			[...room, input.courseId, start, end, input.capacity],
		);
		if (!created.rows[0]) throw Error("INVALID_BOOKING");
		result = created.rows[0];
		await record(course.branch, result, "demo_session", "demo_session.opened");
	} else {
		const pick =
			"sessionId" in input
				? input
				: (
						await db.query(
							'SELECT session_id AS "sessionId",lead_id AS "leadId" FROM admissions.bookings WHERE id=$1',
							[bookingId],
						)
					).rows[0];
		if (!pick) throw Error("NOT_FOUND");
		const lead = (
			await db.query(
				"SELECT l.id,l.stage,l.version,l.course_id,l.branch_id FROM admissions.leads l JOIN admissions.contacts c USING(org_id) WHERE l.id=$1 AND l.contact_id=c.id AND c.adult_status='CONFIRMED_ADULT' FOR UPDATE OF l",
				[pick.leadId],
			)
		).rows[0];
		if (!lead) throw Error("NOT_FOUND");
		await lockContact(db, lead.id);
		const slot = (
			await db.query(
				"SELECT * FROM admissions.demo_sessions WHERE id=$1 AND branch_id=$2 AND course_id=$3 FOR UPDATE",
				[pick.sessionId, lead.branch_id, lead.course_id],
			)
		).rows[0];
		if (!slot) throw Error("NOT_FOUND");
		if (
			slot.status !== "OPEN" ||
			lead.stage !== "QUALIFIED" ||
			!(
				await db.query(`${courseSql} AND c.id=$1 FOR SHARE OF c,b`, [
					lead.course_id,
				])
			).rowCount
		)
			throw Error("BOOKING_STALE");
		const branch = lead.branch_id;
		if ("sessionId" in input) {
			if (input.leadVersion !== lead.version || etag !== `"${slot.version}"`)
				throw Error("BOOKING_STALE");
			const expired = await db.query<Result>(
				"UPDATE admissions.bookings SET status='EXPIRED',version=version+1,updated_at=clock_timestamp() WHERE session_id=$1 AND status='HELD' AND hold_expires_at<=clock_timestamp() RETURNING id,version",
				[slot.id],
			);
			for (const row of expired.rows)
				await record(branch, row, "booking", "booking.expired");
			const conflict = await db.query(
				`SELECT FROM admissions.bookings x JOIN admissions.leads l ON x.org_id=l.org_id AND x.lead_id=l.id
 JOIN admissions.demo_sessions s ON s.org_id=x.org_id AND s.id=x.session_id
 WHERE (x.status='CONFIRMED' OR (x.status='HELD' AND x.hold_expires_at>clock_timestamp()))
 AND (l.id=$1 OR (l.contact_id=(SELECT contact_id FROM admissions.leads WHERE id=$1) AND s.starts_at<$3 AND s.ends_at>$2))`,
				[lead.id, slot.starts_at, slot.ends_at],
			);
			if (conflict.rowCount) throw Error("ACTIVE_BOOKING");
			const held = await db.query<Result>(
				`INSERT INTO admissions.bookings(org_id,branch_id,course_id,lead_id,session_id,status,hold_expires_at)
 SELECT org_id,branch_id,course_id,$2,id,'HELD',least(starts_at,clock_timestamp()+interval '5 minutes') FROM admissions.demo_sessions
 WHERE id=$1 AND starts_at>clock_timestamp() AND capacity>(SELECT count(*) FROM admissions.bookings WHERE session_id=$1 AND status IN ('HELD','CONFIRMED','ATTENDED')) RETURNING id,version`,
				[slot.id, lead.id],
			);
			if (!held.rows[0]) throw Error("CAPACITY");
			result = held.rows[0];
			await record(branch, result, "booking", "booking.held");
		} else {
			const confirmed = await db.query<Result>(
				`UPDATE admissions.bookings SET status='CONFIRMED',booked_at=statement_timestamp(),confirmed_by=$2,updated_at=statement_timestamp(),version=version+1
 WHERE id=$1 AND version=$3 AND status='HELD' AND hold_expires_at>clock_timestamp() AND $4::timestamptz>clock_timestamp() RETURNING id,version`,
				[bookingId, m.actor_id, Number(etag?.slice(1, -1)), slot.starts_at],
			);
			if (!confirmed.rows[0]) throw Error("BOOKING_STALE");
			result = confirmed.rows[0];
			const next = lead.version + 1;
			await db.query(
				"UPDATE admissions.leads SET stage='DEMO_BOOKED',version=$2,updated_at=now() WHERE id=$1",
				[lead.id, next],
			);
			await db.query(
				"INSERT INTO admissions.lead_history(org_id,lead_id,version,actor_id,command_key,fingerprint,action,detail) VALUES($1,$2,$3,$4,$5,$6,'lead.transitioned','Demo booked · staff recorded explicit learner confirmation')",
				[org, lead.id, next, m.actor_id, request, fingerprint],
			);
			await db.query(
				"INSERT INTO admissions.booking_reminders(org_id,booking_id,due_at) VALUES($1,$2,greatest(statement_timestamp(),$3::timestamptz-interval '24 hours'))",
				[org, result.id, slot.starts_at],
			);
			await record(
				branch,
				{ id: lead.id, version: next },
				"lead",
				"lead.transitioned",
			);
			await record(branch, result, "booking", "booking.confirmed");
		}
	}
	await db.query(
		"INSERT INTO admissions.booking_commands(org_id,actor_id,command_key,fingerprint,object_id,result_version) VALUES($1,$2,$3,$4,$5,$6)",
		[org, m.actor_id, key, fingerprint, result.id, result.version],
	);
	return result;
}
