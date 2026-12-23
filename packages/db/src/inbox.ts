import {
	createCipheriv,
	createDecipheriv,
	createHmac,
	randomBytes,
} from "node:crypto";
import type { PoolClient } from "pg";
import { threadAction } from "../../runtime/src/inbox.js";
import { keySchema } from "../../runtime/src/catalogue.js";
import { lockContact } from "./leads.js";

type Member = { org_id: string; actor_id: string; member_role: string };
type Entry = {
	kind: string;
	version: number;
	encrypted_text: Buffer | null;
	at: Date;
};
function secret(org: string, purpose: string) {
	const key = process.env.ORVEX_CONTACT_KEY;
	if (!key || key.length < 32) throw Error("CONTACT_KEY");
	return createHmac("sha256", key).update(`inbox:${purpose}:${org}`).digest();
}
function encrypt(
	org: string,
	id: string,
	version: number,
	kind: string,
	text: string,
) {
	const iv = randomBytes(12);
	const cipher = createCipheriv("aes-256-gcm", secret(org, "text"), iv);
	cipher.setAAD(Buffer.from(`${id}:${version}:${kind}`));
	const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
	return Buffer.concat([iv, cipher.getAuthTag(), body]);
}
function content(org: string, id: string, e: Entry) {
	const data = e.encrypted_text;
	if (!data)
		return e.kind === "TAKEOVER"
			? "Staff took control"
			: "Released to manual queue";
	const cipher = createDecipheriv(
		"aes-256-gcm",
		secret(org, "text"),
		data.subarray(0, 12),
	);
	cipher.setAAD(Buffer.from(`${id}:${e.version}:${e.kind}`));
	cipher.setAuthTag(data.subarray(12, 28));
	return Buffer.concat([
		cipher.update(data.subarray(28)),
		cipher.final(),
	]).toString();
}
const actions = {
	INBOUND: "message_received",
	TAKEOVER: "takeover_started",
	RELEASE: "released",
	NOTE: "note_added",
	REPLY: "reply_posted",
} as const;
async function append(
	db: PoolClient,
	m: Member,
	id: string,
	version: number,
	kind: keyof typeof actions,
	key: string,
	request: string,
	fingerprint: string,
	text?: string,
) {
	const event = `conversation.${actions[kind]}`;
	await db.query(
		"INSERT INTO admissions.thread_entries(org_id,conversation_id,version,kind,actor_id,command_key,fingerprint,encrypted_text) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
		[
			m.org_id,
			id,
			version,
			kind,
			m.actor_id,
			key,
			fingerprint,
			text ? encrypt(m.org_id, id, version, kind, text) : null,
		],
	);
	await db.query(
		"INSERT INTO admissions.audit_events(org_id,actor_kind,actor_id,action,object_type,object_id,result,correlation_id) VALUES($1,$2,$3,$4,'conversation',$5,'OK',$6)",
		[
			m.org_id,
			kind === "INBOUND" ? "WIDGET" : "STAFF",
			m.actor_id,
			event,
			id,
			request,
		],
	);
	await db.query(
		"INSERT INTO admissions.outbox_events(org_id,event_type,schema_version,aggregate_type,aggregate_id,aggregate_version,actor_ref,correlation_id) VALUES($1,$2,1,'conversation',$3,$4,$5,$6)",
		[m.org_id, `${event}.v1`, id, version, m.actor_id, request],
	);
}
export async function openThread(
	db: PoolClient,
	m: Member,
	lead: string,
	session: string,
	key: string,
	request: string,
) {
	const row = await db.query<{ id: string }>(
		"INSERT INTO admissions.conversations(org_id,lead_id,session_hash) VALUES($1,$2,$3) RETURNING id",
		[m.org_id, lead, session],
	);
	const id = row.rows[0]?.id;
	if (!id) throw Error("NOT_FOUND");
	await append(
		db,
		m,
		id,
		1,
		"INBOUND",
		key,
		request,
		"staff-review",
		"Visitor requested staff review of this course.",
	);
}
const joins = `FROM admissions.conversations c
 JOIN admissions.leads l ON l.org_id=c.org_id AND l.id=c.lead_id
 JOIN admissions.branches b ON b.org_id=l.org_id AND b.id=l.branch_id
 JOIN admissions.courses k ON k.org_id=l.org_id AND k.id=l.course_id
 JOIN admissions.branch_counsellors s ON s.org_id=l.org_id AND s.branch_id=l.branch_id AND s.membership_id=l.assigned_membership_id
 JOIN admissions.memberships a ON a.org_id=s.org_id AND a.id=s.membership_id
 WHERE b.archived_at IS NULL AND ($1::boolean OR (a.status='ACTIVE' AND a.role='COUNSELLOR' AND a.user_id=$2))`;
function staff(m: Member) {
	if (!["OWNER", "COUNSELLOR"].includes(m.member_role))
		throw Error("FORBIDDEN");
	return [m.member_role === "OWNER", m.actor_id];
}
export async function listThreads(db: PoolClient, m: Member) {
	const threads = await db.query(
		`SELECT c.id,c.version,c.epoch,k.name AS course,b.name AS branch,s.label AS assigned,
 (SELECT draft FROM admissions.inbox_state WHERE conversation_id=c.id) AS private_draft,
 coalesce((SELECT version FROM admissions.inbox_state WHERE conversation_id=c.id),0) AS "personalVersion",
 (SELECT count(*)::int FROM admissions.thread_entries e WHERE e.conversation_id=c.id AND e.kind='INBOUND'
 AND e.version>coalesce((SELECT read_through FROM admissions.inbox_state WHERE conversation_id=c.id),0)) AS unread,
 CASE WHEN c.taken_by IS NULL THEN 'OFF' WHEN c.taken_by=$2 THEN 'MINE' ELSE 'OTHER' END AS control,
 (l.stage NOT IN ('LOST','DISQUALIFIED') AND EXISTS(SELECT FROM admissions.active_web_permissions p WHERE p.org_id=c.org_id AND p.session_hash=c.session_hash AND p.lead_id=l.id)) AS "canReply"
 ${joins} ORDER BY c.updated_at DESC,c.id LIMIT 50`,
		staff(m),
	);
	const entries = await db.query<Entry & { conversation_id: string }>(
		`SELECT e.conversation_id,e.version,e.kind,e.encrypted_text,e.occurred_at AS at
		 FROM admissions.thread_entries e JOIN unnest($3::uuid[],$4::integer[]) AS snapshot(id,version)
		 ON snapshot.id=e.conversation_id AND e.version<=snapshot.version
		 WHERE e.conversation_id IN (SELECT c.id ${joins}) ORDER BY e.version`,
		[
			...staff(m),
			threads.rows.map((t) => t.id),
			threads.rows.map((t) => t.version),
		],
	);
	return threads.rows.map(({ private_draft, ...t }) => ({
		...t,
		draft: private_draft
			? content(m.org_id, `${t.id}:${m.actor_id}`, {
					encrypted_text: private_draft,
					kind: "DRAFT",
					version: 0,
					at: new Date(),
				})
			: null,
		entries: entries.rows
			.filter((e) => e.conversation_id === t.id)
			.map((e) => ({
				version: e.version,
				kind: e.kind,
				at: e.at,
				text: content(m.org_id, t.id, e),
			})),
	}));
}
export async function act(
	db: PoolClient,
	m: Member,
	id: string,
	body: unknown,
	etag: string | undefined,
	key: string,
	request: string,
) {
	const auth = staff(m);
	const parsed = threadAction.safeParse(body);
	if (
		!parsed.success ||
		!keySchema.safeParse(key).success ||
		!keySchema.safeParse(id).success ||
		!/^"[1-9]\d*"$/.test(etag ?? "")
	)
		throw Error("BAD_THREAD");
	const input = parsed.data;
	await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,5))", [
		`${m.org_id}:${m.actor_id}:${key}`,
	]);
	const thread = (
		await db.query(
			`SELECT c.version,c.epoch,c.taken_by,c.session_hash,l.id AS lead,l.stage ${joins} AND c.id=$3 FOR UPDATE OF l,c ${m.member_role === "COUNSELLOR" ? "FOR SHARE OF a" : ""}`,
			[...auth, id],
		)
	).rows[0];
	if (!thread) throw Error("NOT_FOUND");
	const fingerprint = createHmac("sha256", secret(m.org_id, "command"))
		.update(JSON.stringify([id, etag, input]))
		.digest("hex");
	const replay = (
		await db.query(
			"SELECT version,fingerprint FROM admissions.thread_entries WHERE actor_id=$1 AND command_key=$2 UNION ALL SELECT thread_version,fingerprint FROM admissions.inbox_commands WHERE actor_id=$1 AND command_key=$2",
			[m.actor_id, key],
		)
	).rows[0];
	if (replay) {
		if (replay.fingerprint !== fingerprint) throw Error("CONFLICT");
		return { id, version: replay.version };
	}
	if (etag !== `"${thread.version}"` || input.epoch !== thread.epoch)
		throw Error("STALE_THREAD");
	const mine = thread.taken_by === m.actor_id;
	if ("personalVersion" in input) {
		const draft =
			input.action === "DRAFT"
				? encrypt(m.org_id, `${id}:${m.actor_id}`, 0, "DRAFT", input.text)
				: null;
		const previous = await db.query(
			"SELECT version FROM admissions.inbox_state WHERE conversation_id=$1",
			[id],
		);
		if ((previous.rows[0]?.version ?? 0) !== input.personalVersion)
			throw Error("STALE_THREAD");
		if (input.action === "DRAFT" && !mine) throw Error("FORBIDDEN");
		await db.query(
			`INSERT INTO admissions.inbox_state AS s(org_id,conversation_id,actor_id,version,read_through,draft)
	 VALUES($1,$2,$3,1,$4,$5) ON CONFLICT(org_id,conversation_id,actor_id)
	 DO UPDATE SET version=s.version+1,updated_at=now(),read_through=greatest(s.read_through,excluded.read_through),
	 draft=CASE WHEN $6 THEN s.draft ELSE excluded.draft END`,
			[
				m.org_id,
				id,
				m.actor_id,
				input.action === "READ" ? thread.version : 0,
				draft,
				input.action === "READ",
			],
		);
		await db.query(
			"INSERT INTO admissions.inbox_commands(org_id,conversation_id,actor_id,command_key,fingerprint,thread_version) VALUES($1,$2,$3,$4,$5,$6)",
			[m.org_id, id, m.actor_id, key, fingerprint, thread.version],
		);
		await db.query(
			"INSERT INTO admissions.audit_events(org_id,actor_kind,actor_id,action,object_type,object_id,result,correlation_id) VALUES($1,'STAFF',$2,$3,'conversation',$4,'OK',$5)",
			[
				m.org_id,
				m.actor_id,
				`inbox.${input.action.toLowerCase()}`,
				id,
				request,
			],
		);
		await db.query(
			"INSERT INTO admissions.outbox_events(org_id,event_type,schema_version,aggregate_type,aggregate_id,aggregate_version,actor_ref,correlation_id) VALUES($1,'inbox.state_changed.v1',1,'inbox_state',$2,$3,$4,$5)",
			[m.org_id, id, input.personalVersion + 1, m.actor_id, request],
		);
		return { id, version: thread.version };
	}
	if (input.action === "TAKEOVER" && thread.taken_by)
		throw Error("STALE_THREAD");
	if (input.action === "RELEASE" && !mine && m.member_role !== "OWNER")
		throw Error("FORBIDDEN");
	if (input.action === "RELEASE" && !thread.taken_by)
		throw Error("STALE_THREAD");
	if (input.action === "REPLY") {
		if (!mine) throw Error("FORBIDDEN");
		await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,1))", [
			thread.session_hash,
		]);
		await lockContact(db, thread.lead);
		if (
			["LOST", "DISQUALIFIED"].includes(thread.stage) ||
			!(
				await db.query(
					"SELECT 1 FROM admissions.active_web_permissions WHERE session_hash=$1 AND lead_id=$2",
					[thread.session_hash, thread.lead],
				)
			).rowCount
		)
			throw Error("REPLY_BLOCKED");
		const stored = (
			await db.query(
				"SELECT draft FROM admissions.inbox_state WHERE conversation_id=$1",
				[id],
			)
		).rows[0]?.draft;
		if (
			stored &&
			content(m.org_id, `${id}:${m.actor_id}`, {
				encrypted_text: stored,
				kind: "DRAFT",
				version: 0,
				at: new Date(),
			}) === input.text
		)
			await db.query(
				"UPDATE admissions.inbox_state SET draft=NULL,version=version+1,updated_at=now() WHERE conversation_id=$1",
				[id],
			);
	}
	const control = input.action === "TAKEOVER" || input.action === "RELEASE";
	const holder = control
		? input.action === "TAKEOVER"
			? m.actor_id
			: null
		: thread.taken_by;
	const version = thread.version + 1;
	await db.query(
		"UPDATE admissions.conversations SET taken_by=$2,epoch=epoch+$3,version=version+1,updated_at=now() WHERE id=$1",
		[id, holder, control ? 1 : 0],
	);
	await append(
		db,
		m,
		id,
		version,
		input.action,
		key,
		request,
		fingerprint,
		"text" in input ? input.text : undefined,
	);
	return { id, version };
}
export async function inbound(
	db: PoolClient,
	m: Member,
	session: string,
	branch: string,
	key: string,
	text: string,
	request: string,
) {
	if (m.member_role !== "WIDGET") throw Error("FORBIDDEN");
	const row = (
		await db.query(
			`SELECT c.id,c.version,l.id AS lead FROM admissions.conversations c
 JOIN admissions.leads l ON l.org_id=c.org_id AND l.id=c.lead_id
 WHERE c.session_hash=$1 AND l.branch_id=$2 AND l.stage NOT IN ('LOST','DISQUALIFIED') FOR UPDATE OF l,c`,
			[session, branch],
		)
	).rows[0];
	if (!row) throw Error("NOT_FOUND");
	await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,1))", [
		session,
	]);
	await lockContact(db, row.lead);
	if (
		!(
			await db.query(
				"SELECT FROM admissions.active_web_permissions WHERE session_hash=$1 AND lead_id=$2",
				[session, row.lead],
			)
		).rowCount
	)
		throw Error("REPLY_BLOCKED");
	const scopedKey = createHmac("sha256", secret(m.org_id, "visitor-key"))
		.update(session)
		.update(key)
		.digest("hex")
		.slice(0, 32);
	const fingerprint = createHmac("sha256", secret(m.org_id, "visitor-text"))
		.update(text)
		.digest("hex");
	const prior = (
		await db.query(
			"SELECT fingerprint FROM admissions.thread_entries WHERE actor_id=$1 AND command_key=$2",
			[m.actor_id, scopedKey],
		)
	).rows[0];
	if (prior) {
		if (prior.fingerprint !== fingerprint) throw Error("CONFLICT");
		return;
	}
	await db.query(
		"UPDATE admissions.conversations SET version=version+1,updated_at=now() WHERE id=$1",
		[row.id],
	);
	await append(
		db,
		m,
		row.id,
		row.version + 1,
		"INBOUND",
		scopedKey,
		request,
		fingerprint,
		text,
	);
}

export async function inboxCursor(db: PoolClient, m: Member) {
	const snapshot = await db.query(
		`SELECT c.id,c.version,l.version AS lead_version,c.epoch,
 (SELECT version FROM admissions.inbox_state WHERE conversation_id=c.id) AS personal,
 EXISTS(SELECT FROM admissions.active_web_permissions p WHERE p.session_hash=c.session_hash) AS permitted
 ${joins} ORDER BY c.updated_at DESC,c.id LIMIT 50`,
		staff(m),
	);
	return createHmac("sha256", secret(m.org_id, "sse"))
		.update(m.actor_id)
		.update(JSON.stringify(snapshot.rows))
		.digest("base64url");
}
export async function webReplies(
	db: PoolClient,
	m: Member,
	session: string,
	branch: string,
) {
	const rows = await db.query<Entry & { conversation_id: string }>(
		`SELECT e.conversation_id,e.kind,e.version,e.encrypted_text,e.occurred_at AS at
 FROM admissions.active_web_permissions p JOIN admissions.conversations c ON c.org_id=p.org_id AND c.session_hash=p.session_hash AND c.lead_id=p.lead_id
 JOIN admissions.leads l ON l.org_id=c.org_id AND l.id=c.lead_id
 JOIN admissions.thread_entries e ON e.org_id=c.org_id AND e.conversation_id=c.id
 WHERE p.session_hash=$1 AND l.branch_id=$2 AND (e.kind='REPLY' OR (e.kind='INBOUND' AND e.version>1)) ORDER BY e.version`,
		[session, branch],
	);
	return rows.rows.map((e) => ({
		author: e.kind === "REPLY" ? "Staff" : "You",
		at: e.at,
		text: content(m.org_id, e.conversation_id, e),
	}));
}
