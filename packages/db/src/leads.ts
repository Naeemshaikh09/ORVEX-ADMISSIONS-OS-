import {
	createCipheriv,
	createDecipheriv,
	createHmac,
	randomBytes,
	randomUUID,
} from "node:crypto";
import type { PoolClient } from "pg";
import {
	command,
	moves,
	outcomes,
	type Stage,
	type Pipeline,
} from "../../runtime/src/leads.js";
import { keySchema } from "../../runtime/src/catalogue.js";
type Member = { org_id: string; actor_id: string; member_role: string };
export function secrets(m: Member) {
	if (!["OWNER", "COUNSELLOR", "WIDGET"].includes(m.member_role))
		throw Error("FORBIDDEN");
	const key = process.env.ORVEX_CONTACT_KEY;
	if (!key || key.length < 32) throw Error("CONTACT_KEY");
	const derive = (purpose: string) =>
		createHmac("sha256", key).update(m.org_id).update(purpose).digest();
	return {
		cipher: derive("identity"),
		digest: (s: string) =>
			createHmac("sha256", derive("lookup")).update(s).digest("hex"),
	};
}
function seal(key: Buffer, value: string, id: string) {
	const iv = randomBytes(12);
	const c = createCipheriv("aes-256-gcm", key, iv);
	c.setAAD(Buffer.from(id));
	const encrypted = Buffer.concat([c.update(value, "utf8"), c.final()]);
	return Buffer.concat([iv, c.getAuthTag(), encrypted]);
}
export function masked(key: Buffer, data: Buffer, id: string) {
	const c = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
	c.setAAD(Buffer.from(id));
	c.setAuthTag(data.subarray(12, 28));
	const s = Buffer.concat([c.update(data.subarray(28)), c.final()]).toString();
	return s.includes("@")
		? `${s.indexOf("@") > 2 ? s.slice(0, 2) : ""}•••@${s.split("@")[1]}`
		: `•••• ${s.slice(-4)}`;
}
export const staffSql = `SELECT s.membership_id AS id,s.branch_id AS branch,s.label FROM admissions.branch_counsellors s
 JOIN admissions.memberships m ON m.org_id=s.org_id AND m.id=s.membership_id WHERE m.status='ACTIVE' AND m.role='COUNSELLOR'`;
export const courseSql = `SELECT c.id,c.branch_id AS branch,b.name||' · '||v.title AS name FROM admissions.courses c
 JOIN admissions.course_versions v ON v.org_id=c.org_id AND v.course_id=c.id AND v.id=c.current_published_version_id
 JOIN admissions.branches b ON b.id=c.branch_id AND b.org_id=c.org_id
 WHERE c.active AND b.archived_at IS NULL AND v.status='PUBLISHED' AND v.valid_from<=now() AND v.valid_to>now()`;
export class DuplicateLead extends Error {
	constructor(readonly existing: string) {
		super("DUPLICATE_LEAD");
	}
}
export async function overview(db: PoolClient, m: Member) {
	if (m.member_role !== "OWNER") throw Error("FORBIDDEN");
	const result =
		await db.query(`SELECT statement_timestamp() AS "asOf",count(*)::int AS total,
 count(*) FILTER(WHERE l.stage='QUALIFIED')::int AS qualified,
 count(*) FILTER(WHERE t.id IS NOT NULL)::int AS open,
 count(*) FILTER(WHERE t.due_at<now())::int AS overdue,
 count(*) FILTER(WHERE t.escalated_at IS NOT NULL AND t.due_at<now())::int AS escalated
 FROM admissions.leads l LEFT JOIN admissions.tasks t ON t.org_id=l.org_id AND t.lead_id=l.id AND t.status='OPEN'`);
	return result.rows[0];
}
export async function pipeline(
	db: PoolClient,
	m: Member,
	tasks = false,
	query: Record<string, unknown> = {},
): Promise<Pipeline> {
	if (m.member_role !== "OWNER" && !(tasks && m.member_role === "COUNSELLOR"))
		throw Error("FORBIDDEN");
	const { cipher, digest } = secrets(m);
	const { limit = "50", after = "", stage = "", id = "" } = query;
	if (
		typeof limit !== "string" ||
		!/^([1-9]\d?|100)$/.test(limit) ||
		typeof stage !== "string" ||
		(stage &&
			!Object.hasOwn(moves, stage) &&
			!["OPEN", "OVERDUE", "ESCALATED"].includes(stage)) ||
		typeof id !== "string" ||
		(id && !keySchema.safeParse(id).success) ||
		typeof after !== "string" ||
		after.length > 512
	)
		throw Error("INVALID_PAGE");
	const sign = (value: string) =>
		digest(
			JSON.stringify([
				"leads",
				m.actor_id,
				m.member_role,
				tasks,
				stage,
				id,
				value,
			]),
		);
	let timestamp: string | null = null;
	let last: string | null = null;
	if (after) {
		const [value, signature, ...extra] = after.split(".");
		if (!value || extra.length || sign(value) !== signature)
			throw Error("INVALID_PAGE");
		[timestamp, last] = JSON.parse(Buffer.from(value, "base64url").toString());
	}
	const courses = tasks
		? { rows: [] }
		: await db.query<Pipeline["courses"][number]>(`${courseSql} ORDER BY name`);
	const staff = tasks
		? { rows: [] }
		: await db.query<Pipeline["staff"][number]>(`${staffSql} ORDER BY label`);
	const leads = await db.query<
		Omit<Pipeline["leads"][number], "contact"> & {
			encrypted_value: Buffer;
			contact_id: string;
			sort_time: string;
		}
	>(
		`
 SELECT l.id,l.version,l.stage,l.source,l.contact_id,i.encrypted_value,l.branch_id AS branch,l.assigned_membership_id AS owner,s.label,
 EXISTS(SELECT FROM admissions.contact_stops cs WHERE cs.org_id=l.org_id AND cs.contact_id=l.contact_id) AS suppressed,
 (CASE WHEN $1 THEN t.due_at ELSE l.created_at END)::text AS sort_time,(t.escalated_at IS NOT NULL AND t.due_at<now()) AS escalated,
 b.name||' · '||c.name AS course,t.kind,t.due_at AS due,coalesce(t.due_at<now(),false) AS overdue,
 (SELECT json_agg(json_build_object('version',h.version,'detail',h.detail,'at',h.occurred_at) ORDER BY h.version DESC)
 FROM admissions.lead_history h WHERE h.org_id=l.org_id AND h.lead_id=l.id) AS history
 FROM admissions.leads l JOIN admissions.contact_identities i USING(org_id,contact_id)
 JOIN admissions.courses c ON c.org_id=l.org_id AND c.id=l.course_id
 JOIN admissions.branches b ON b.org_id=l.org_id AND b.id=l.branch_id
 JOIN admissions.branch_counsellors s ON s.org_id=l.org_id AND s.membership_id=l.assigned_membership_id AND s.branch_id=l.branch_id
 LEFT JOIN admissions.tasks t ON t.org_id=l.org_id AND t.lead_id=l.id AND t.status='OPEN'
 WHERE (NOT $1::boolean OR (t.id IS NOT NULL AND b.archived_at IS NULL))
 AND ($2::boolean OR EXISTS(SELECT 1 FROM admissions.memberships m WHERE m.org_id=l.org_id AND m.id=s.membership_id AND m.user_id=$3 AND m.status='ACTIVE' AND m.role='COUNSELLOR'))
 AND ($4::text='' OR l.stage=$4 OR ($4='OPEN' AND t.id IS NOT NULL) OR ($4='OVERDUE' AND t.due_at<now()) OR ($4='ESCALATED' AND t.escalated_at IS NOT NULL AND t.due_at<now()))
 AND ($5::uuid IS NULL OR l.id=$5)
 AND ($6::timestamptz IS NULL OR CASE WHEN $1 THEN (t.due_at,l.id)>($6,$7::uuid) ELSE (l.created_at,l.id)<($6,$7::uuid) END)
 ORDER BY CASE WHEN $1 THEN t.due_at END,CASE WHEN $1 THEN l.id END, l.created_at DESC,l.id DESC LIMIT $8`,
		[
			tasks,
			m.member_role === "OWNER",
			m.actor_id,
			stage,
			id || null,
			timestamp,
			last,
			Number(limit) + 1,
		],
	);
	const rows = leads.rows.slice(0, Number(limit));
	const end = rows.at(-1);
	const cursor =
		end && leads.rows.length > rows.length
			? Buffer.from(JSON.stringify([end.sort_time, end.id])).toString(
					"base64url",
				)
			: null;
	return {
		nextCursor: cursor ? `${cursor}.${sign(cursor)}` : null,
		courses: courses.rows,
		staff: staff.rows,
		leads: rows.map(
			({ encrypted_value, contact_id, sort_time: _sort, ...row }) => ({
				...row,
				contact: masked(cipher, encrypted_value, contact_id),
			}),
		),
	};
}

export async function writeLead(
	db: PoolClient,
	m: Member,
	body: unknown,
	key: string,
	request: string,
	target?: string,
	etag?: string,
) {
	const { cipher, digest } = secrets(m);
	const parsed = command.safeParse(body);
	if (!parsed.success || !keySchema.safeParse(key).success)
		throw Error("INVALID_LEAD");
	const input = parsed.data;
	const web = m.member_role === "WIDGET";
	if (web && input.action !== "create") throw Error("FORBIDDEN");
	if (
		m.member_role === "COUNSELLOR" &&
		input.action !== "followup" &&
		input.action !== "snooze"
	)
		throw Error("FORBIDDEN");
	if (
		input.action === "create"
			? target !== undefined
			: !keySchema.safeParse(target).success || !/^"[1-9]\d*"$/.test(etag ?? "")
	)
		throw Error("INVALID_LEAD");
	const org = m.org_id;
	const fingerprint = digest(JSON.stringify([target, etag, input]));
	const lock = async (value: string) => {
		await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
			`${org}:${value}`,
		]);
	};
	await lock(key);
	if (m.member_role === "COUNSELLOR") {
		const owned = await db.query(
			`SELECT 1 FROM admissions.leads l
		JOIN admissions.branch_counsellors s ON s.org_id=l.org_id AND s.membership_id=l.assigned_membership_id AND s.branch_id=l.branch_id
		JOIN admissions.branches b ON b.org_id=l.org_id AND b.id=l.branch_id
		JOIN admissions.memberships m ON m.org_id=s.org_id AND m.id=s.membership_id
		WHERE l.id=$1 AND m.user_id=$2 AND m.status='ACTIVE' AND m.role='COUNSELLOR' AND b.archived_at IS NULL FOR UPDATE OF l FOR SHARE OF m`,
			[target, m.actor_id],
		);
		if (!owned.rowCount) throw Error("NOT_FOUND");
	}
	const replay = (
		await db.query<{ id: string; version: number; fingerprint: string }>(
			"SELECT lead_id AS id,version,fingerprint FROM admissions.lead_history WHERE org_id=$1 AND actor_id=$2 AND command_key=$3",
			[org, m.actor_id, key],
		)
	).rows[0];
	if (replay) {
		if (replay.fingerprint !== fingerprint) throw Error("CONFLICT");
		return { id: replay.id, version: replay.version };
	}
	if (
		!(
			await db.query(
				"SELECT 1 FROM admissions.organizations WHERE org_id=$1 AND status IN ('ACTIVE','TRIAL')",
				[org],
			)
		).rowCount
	)
		throw Error("FORBIDDEN");
	const id = target ?? randomUUID();
	let branch: string;
	let version = 1;
	let detail: string;
	let event: string;
	async function counsellor(owner: string, branchId: string) {
		const person = (
			await db.query<{ label: string }>(
				`${staffSql} AND s.membership_id=$1 AND s.branch_id=$2 FOR SHARE OF m`,
				[owner, branchId],
			)
		).rows[0];
		if (!person) throw Error("NOT_FOUND");
		return person.label;
	}
	if (input.action === "create") {
		const course = (
			await db.query<{ branch: string }>(`${courseSql} AND c.id=$1`, [
				input.course,
			])
		).rows[0];
		if (!course) throw Error("NOT_FOUND");
		branch = course.branch;
		const label = await counsellor(input.owner, branch);
		const { type, value } = input.contact;
		const hash = digest(`${type}:${value}`);
		await lock(hash);
		let contact = (
			await db.query<{ contact_id: string }>(
				"SELECT contact_id FROM admissions.contact_identities WHERE type=$1 AND normalized_hash=$2",
				[type, hash],
			)
		).rows[0]?.contact_id;
		if (!contact) {
			contact = randomUUID();
			await db.query(
				"INSERT INTO admissions.contacts(org_id,id,adult_status) VALUES($1,$2,'CONFIRMED_ADULT')",
				[org, contact],
			);
			await db.query(
				"INSERT INTO admissions.contact_identities(org_id,contact_id,type,normalized_hash,encrypted_value,source) VALUES($1,$2,$3,$4,$5,$6)",
				[
					org,
					contact,
					type,
					hash,
					seal(cipher, value, contact),
					web ? "WEB_WIDGET" : "MANUAL",
				],
			);
		}
		const created = await db.query(
			"INSERT INTO admissions.leads(org_id,id,contact_id,branch_id,course_id,assigned_membership_id,source) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING",
			[
				org,
				id,
				contact,
				branch,
				input.course,
				input.owner,
				web ? "WEB_WIDGET" : "MANUAL",
			],
		);
		if (!created.rowCount) {
			const existing = await db.query<{ id: string; version: number }>(
				"SELECT id,version FROM admissions.leads WHERE contact_id=$1 AND branch_id=$2 AND course_id=$3 AND stage NOT IN ('LOST','DISQUALIFIED') FOR UPDATE",
				[contact, branch, input.course],
			);
			if (existing.rows[0]) {
				if (web) return existing.rows[0];
				throw new DuplicateLead(existing.rows[0].id);
			}
		}
		if (!created.rowCount) throw Error("DUPLICATE_LEAD");
		detail = `${web ? "Web enquiry" : "Manual enquiry"} · assigned to ${label}`;
		event = "lead.created";
	} else {
		const current = (
			await db.query<{
				version: number;
				branch_id: string;
				stage: Stage;
				assigned_membership_id: string;
			}>(
				"SELECT version,branch_id,stage,assigned_membership_id FROM admissions.leads WHERE id=$1 FOR UPDATE",
				[id],
			)
		).rows[0];
		if (!current) throw Error("NOT_FOUND");
		if (
			etag !== `"${current.version}"` ||
			(!moves[current.stage].length &&
				current.stage !== "DEMO_BOOKED" &&
				input.action !== "optout")
		)
			throw Error("STALE_LEAD");
		version = current.version + 1;
		branch = current.branch_id;
		let owner = current.assigned_membership_id;
		let stage = current.stage;
		if (input.action === "optout") {
			if (m.member_role !== "OWNER") throw Error("FORBIDDEN");
			await lockContact(db, id);
			const stop = await db.query(
				"INSERT INTO admissions.contact_stops(org_id,contact_id,recorded_by) SELECT org_id,contact_id,$2 FROM admissions.leads WHERE id=$1 ON CONFLICT DO NOTHING",
				[id, m.actor_id],
			);
			if (!stop.rowCount) throw Error("STALE_LEAD");
			detail =
				"Contact opted out across this institute. Internal tasks retained.";
			event = "lead.contact_suppressed";
		} else if (input.action === "snooze") {
			const changed = await db.query(
				"UPDATE admissions.tasks SET due_at=$2,reason=$3,version=version+1,updated_at=now() WHERE lead_id=$1 AND status='OPEN' AND $2::timestamptz>greatest(due_at,statement_timestamp())",
				[id, `${input.due}:00+05:30`, input.reason],
			);
			if (changed.rowCount !== 1) throw Error("SNOOZE_TIME");
			detail = `Snoozed to ${input.due.replace("T", " ")} IST · ${input.reason}`;
			event = "lead.task_snoozed";
		} else if (input.action === "repeat") {
			detail =
				"Repeat enquiry confirmed · retained existing assignment and follow-up";
			event = "lead.repeat_confirmed";
		} else if (input.action === "assign") {
			if (input.owner === owner) throw Error("INVALID_LEAD");
			owner = input.owner;
			detail = `Assigned to ${await counsellor(owner, branch)}`;
			event = "lead.assigned";
		} else if (input.action === "transition") {
			if (!moves[stage].includes(input.to)) throw Error("INVALID_LEAD");
			if (
				stage === "QUALIFIED" &&
				(
					await db.query(
						"SELECT FROM admissions.bookings WHERE lead_id=$1 AND status='HELD' AND hold_expires_at>clock_timestamp()",
						[id],
					)
				).rowCount
			)
				throw Error("ACTIVE_BOOKING");
			stage = input.to;
			detail = `${stage} · ${outcomes[stage]}`;
			event = "lead.transitioned";
		} else {
			detail = input.reason;
			event = "lead.followup_completed";
		}
		const closed = stage === "LOST" || stage === "DISQUALIFIED";
		if ((closed && input.action !== "optout") || input.action === "followup") {
			const done = await db.query(
				"UPDATE admissions.tasks SET status=$2,completed_at=now(),reason=$3,version=version+1,updated_at=now() WHERE lead_id=$1 AND status='OPEN'",
				[id, closed ? "CANCELLED" : "DONE", detail],
			);
			if (done.rowCount !== 1) throw Error("STALE_LEAD");
		}
		await db.query(
			"UPDATE admissions.leads SET assigned_membership_id=$2,stage=$3,version=$4,updated_at=now() WHERE id=$1",
			[id, owner, stage, version],
		);
	}
	if ("due" in input && input.action !== "snooze") {
		const due = `${input.due}:00+05:30`;
		const inserted = await db.query(
			"INSERT INTO admissions.tasks(org_id,lead_id,kind,due_at) SELECT $1,$2,$3,$4::timestamptz WHERE $4::timestamptz>statement_timestamp()",
			[org, id, input.kind, due],
		);
		if (!inserted.rowCount) throw Error("BAD_DUE");
		detail += ` · Next: ${input.kind} by ${input.due.replace("T", " ")} IST`;
	}
	await db.query(
		"INSERT INTO admissions.lead_history(org_id,lead_id,version,actor_id,command_key,fingerprint,action,detail) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
		[org, id, version, m.actor_id, key, fingerprint, event, detail],
	);
	await db.query(
		"INSERT INTO admissions.audit_events(org_id,branch_id,actor_kind,actor_id,action,object_type,object_id,result,correlation_id) VALUES($1,$2,$7,$3,$4,'lead',$5,'OK',$6)",
		[org, branch, m.actor_id, event, id, request, web ? "WIDGET" : "STAFF"],
	);
	await db.query(
		"INSERT INTO admissions.outbox_events(org_id,event_type,schema_version,aggregate_type,aggregate_id,aggregate_version,actor_ref,correlation_id) VALUES($1,$2,1,'lead',$3,$4,$5,$6)",
		[org, `${event}.v1`, id, version, m.actor_id, request],
	);
	return { id, version };
}

// Serialize grant and stop decisions even when two leads reference the same person.
export async function lockContact(db: PoolClient, lead: string) {
	const locked = await db.query(
		"SELECT pg_advisory_xact_lock(hashtextextended(org_id::text||':'||contact_id::text,3)) FROM admissions.leads WHERE id=$1",
		[lead],
	);
	if (!locked.rowCount) throw Error("NOT_FOUND");
}
