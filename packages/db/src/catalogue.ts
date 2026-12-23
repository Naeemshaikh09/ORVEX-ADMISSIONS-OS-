import { createHash, randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import {
	draft,
	batch,
	type CourseDraft,
	keySchema,
	publish,
	type Catalogue,
} from "../../runtime/src/catalogue.js";

type Member = { org_id: string; actor_id: string; member_role: string };
export async function catalogue(
	client: PoolClient,
	m: Member,
): Promise<Catalogue> {
	if (m.member_role !== "OWNER") throw Error("FORBIDDEN");
	const branches = await client.query<Catalogue["branches"][number]>(
		"SELECT id,name FROM admissions.branches WHERE archived_at IS NULL ORDER BY name",
	);
	const courses = await client.query<Catalogue["courses"][number]>(`
 SELECT c.id,c.version,c.code,b.name AS branch,b.id AS "branchId",v.title,v.description,v.revision,
 v.approved_claims AS claims,p.revision AS "currentRevision",p.price_paise::text AS "currentFee",
 COALESCE((SELECT json_agg(json_build_object('id',t.id,'start',t.start_at,'end',t.end_at,'capacity',t.capacity,'mode',t.mode,'revision',r.revision) ORDER BY t.start_at)
 FROM admissions.batches t JOIN admissions.course_versions r ON r.org_id=t.org_id AND r.id=t.course_version_id
 WHERE t.org_id=c.org_id AND t.course_id=c.id AND t.status='SCHEDULED'),'[]') AS batches,
 v.price_paise::text AS "pricePaise",v.duration_hours AS "durationHours",v.fee_terms AS "feeTerms",
 v.mode,v.language,v.prerequisites,v.refund_policy AS "refundPolicy",
 to_char((v.valid_to AT TIME ZONE 'Asia/Kolkata')-interval '1 day','YYYY-MM-DD') AS "validThrough",
 CASE WHEN v.valid_to<=now() THEN 'Expired' WHEN v.status='PUBLISHED' THEN 'Published' ELSE 'Draft' END AS status
 FROM admissions.courses c JOIN admissions.branches b ON b.org_id=c.org_id AND b.id=c.branch_id
 JOIN LATERAL (SELECT * FROM admissions.course_versions x WHERE x.org_id=c.org_id AND x.course_id=c.id ORDER BY revision DESC LIMIT 1) v ON true
 LEFT JOIN admissions.course_versions p ON p.org_id=c.org_id AND p.id=c.current_published_version_id AND p.valid_to>now()
 WHERE b.archived_at IS NULL AND c.active ORDER BY c.updated_at DESC,c.id`);
	return { branches: branches.rows, courses: courses.rows };
}

export async function changeCourse(
	client: PoolClient,
	m: Member,
	key: string,
	requestId: string,
	body: unknown,
	target?: string,
	etag?: string,
	operation?: string,
) {
	if (m.member_role !== "OWNER") throw Error("FORBIDDEN");
	const parsed = target
		? publish.safeParse({
				courseId: target,
				version: /^"[1-9]\d*"$/.test(etag ?? "")
					? Number(etag?.slice(1, -1))
					: 0,
			})
		: draft.safeParse(body);
	if (
		!parsed.success ||
		!keySchema.safeParse(key).success ||
		(target &&
			operation === "publish" &&
			body !== undefined &&
			JSON.stringify(body) !== "{}")
	)
		throw Error("INVALID_COURSE");
	const input = parsed.data;
	const revision = operation === "revisions" ? draft.safeParse(body) : null;
	const schedule = operation === "batches" ? batch.safeParse(body) : null;
	if (revision && !revision.success) throw Error("INVALID_COURSE");
	if (schedule && !schedule.success) throw Error("BAD_BATCH");
	const org = m.org_id;
	const permitted = await client.query(
		"SELECT 1 FROM admissions.organizations WHERE org_id=$1 AND status IN ('ACTIVE','TRIAL')",
		[org],
	);
	if (!permitted.rowCount) throw Error("FORBIDDEN");
	const id = "courseId" in input ? input.courseId : randomUUID();
	const version = "courseId" in input ? input.version + 1 : 1;
	// Preserve pre-0006 creation keys when the new feature list is empty.
	const canonical =
		"claims" in input && !input.claims.length
			? { ...input, claims: undefined }
			: input;
	const fingerprint = createHash("sha256")
		.update(
			JSON.stringify(
				revision || schedule
					? [input, operation, revision?.data ?? schedule?.data]
					: canonical,
			),
		)
		.digest("hex");
	const args = [org, m.actor_id, key, fingerprint];
	const claim = await client.query(
		"INSERT INTO admissions.catalogue_commands(org_id,actor_id,command_key,fingerprint,course_id,result_version) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING",
		[...args, id, version],
	);
	if (!claim.rowCount) {
		const previous = await client.query<{ id: string; version: number }>(
			"SELECT course_id AS id,result_version AS version FROM admissions.catalogue_commands WHERE org_id=$1 AND actor_id=$2 AND command_key=$3 AND fingerprint=$4",
			args,
		);
		if (!previous.rows[0]) throw Error("CONFLICT");
		return previous.rows[0];
	}
	let branch: string;
	let action = "course.drafted";
	if ("courseId" in input) {
		const course = (
			await client.query<{ version: number; branch_id: string; code: string }>(
				`SELECT c.version,c.branch_id,c.code FROM admissions.courses c JOIN admissions.branches b ON b.org_id=c.org_id AND b.id=c.branch_id WHERE c.id=$1 AND c.active AND b.archived_at IS NULL FOR UPDATE OF c`,
				[id],
			)
		).rows[0];
		if (!course) throw Error("NOT_FOUND");
		if (course.version !== input.version) throw Error("STALE_COURSE");
		branch = course.branch_id;
		if (revision?.data) {
			if (
				revision.data.branchId !== branch ||
				revision.data.code !== course.code
			)
				throw Error("INVALID_COURSE");
			await saveRevision(client, org, id, revision.data);
		} else if (schedule?.data) {
			const { start, end, capacity } = schedule.data;
			const inserted = await client.query(
				`INSERT INTO admissions.batches(org_id,branch_id,course_id,course_version_id,mode,start_at,end_at,capacity)
			SELECT c.org_id,c.branch_id,c.id,v.id,v.mode,$2::timestamptz,$3::timestamptz,$4
			FROM admissions.courses c JOIN admissions.course_versions v ON v.org_id=c.org_id AND v.id=c.current_published_version_id
			WHERE c.id=$1 AND v.status='PUBLISHED' AND v.valid_from<=statement_timestamp()
			AND $2::timestamptz>statement_timestamp() AND $2::timestamptz<v.valid_to
			AND NOT EXISTS(SELECT 1 FROM admissions.course_versions n WHERE n.course_id=c.id AND n.revision>v.revision)
			ON CONFLICT(org_id,course_id,start_at) DO NOTHING`,
				[id, `${start}:00+05:30`, `${end}:00+05:30`, capacity],
			);
			if (!inserted.rowCount) {
				const existing = await client.query(
					"SELECT 1 FROM admissions.batches WHERE course_id=$1 AND start_at=$2",
					[id, `${start}:00+05:30`],
				);
				throw Error(existing.rowCount ? "BATCH_EXISTS" : "BAD_BATCH");
			}
			action = "course.batch_scheduled";
		} else {
			action = "course.published";
			const updated = await client.query<{ id: string }>(
				`UPDATE admissions.course_versions SET status='PUBLISHED',approved_by=$2,approved_at=statement_timestamp(),valid_from=statement_timestamp()
 WHERE course_id=$1 AND revision=(SELECT max(revision) FROM admissions.course_versions WHERE course_id=$1) AND status='DRAFT' AND valid_to>statement_timestamp() RETURNING id`,
				[id, m.actor_id],
			);
			if (updated.rowCount !== 1) throw Error("STALE_COURSE");
			await client.query(
				"UPDATE admissions.courses SET current_published_version_id=$2,name=(SELECT title FROM admissions.course_versions WHERE id=$2) WHERE id=$1",
				[id, updated.rows[0]?.id],
			);
		}
		await client.query(
			"UPDATE admissions.courses SET version=version+1,updated_at=now() WHERE id=$1",
			[id],
		);
	} else {
		branch = input.branchId;
		if (
			!(
				await client.query(
					"SELECT 1 FROM admissions.branches WHERE id=$1 AND archived_at IS NULL FOR SHARE",
					[branch],
				)
			).rowCount
		)
			throw Error("NOT_FOUND");
		const inserted = await client.query(
			"INSERT INTO admissions.courses(org_id,id,branch_id,code,name) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",
			[org, id, branch, input.code, input.title],
		);
		if (!inserted.rowCount) throw Error("DUPLICATE_COURSE");
		await saveRevision(client, org, id, input);
	}
	await client.query(
		"INSERT INTO admissions.audit_events(org_id,branch_id,actor_kind,actor_id,action,object_type,object_id,result,correlation_id) VALUES($1,$2,'STAFF',$3,$4,'course',$5,'OK',$6)",
		[org, branch, m.actor_id, action, id, requestId],
	);
	await client.query(
		"INSERT INTO admissions.outbox_events(org_id,event_type,schema_version,aggregate_type,aggregate_id,aggregate_version,actor_ref,correlation_id) VALUES($1,$2,1,'course',$3,$4,$5,$6)",
		[org, `${action}.v1`, id, version, m.actor_id, requestId],
	);
	return { id, version };
}

async function saveRevision(
	client: PoolClient,
	org: string,
	id: string,
	input: CourseDraft,
) {
	await client.query(
		`INSERT INTO admissions.course_versions(org_id,course_id,revision,title,description,price_paise,fee_terms,duration_hours,mode,language,prerequisites,refund_policy,valid_to,approved_claims)
 VALUES($1,$2,(SELECT coalesce(max(revision),0)+1 FROM admissions.course_versions WHERE course_id=$2),$3,$4,$5,$6,$7,$8,$9,$10,$11,($12::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata',$13)`,
		[
			org,
			id,
			input.title,
			input.description,
			input.pricePaise,
			input.feeTerms,
			input.durationHours,
			input.mode,
			input.language,
			input.prerequisites,
			input.refundPolicy,
			input.validThrough,
			input.claims,
		],
	);
}
