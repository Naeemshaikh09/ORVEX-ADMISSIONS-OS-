import { randomUUID } from "node:crypto";
import pg from "pg";
import { test, expect } from "vitest";
import { withMembership } from "../src/membership.js";
import { book } from "../src/booking.js";

test("DOM-01 last seat, expiry, stale confirmation and replay", async () => {
	const password = process.env.ORVEX_SMOKE_PASSWORD;
	if (!password || !process.env.SMOKE_ADMIN_PASSWORD)
		throw Error("Use disposable smoke project only");
	const opts = { host: "127.0.0.1", port: 55432, database: "orvex" };
	const pool = new pg.Pool({ ...opts, user: "smoke_app", password, max: 12 });
	const admin = new pg.Client({
		...opts,
		user: "postgres",
		password: process.env.SMOKE_ADMIN_PASSWORD,
	});
	await admin.connect();
	try {
		const org = randomUUID(),
			courseId = randomUUID(),
			revision = randomUUID(),
			slug = "race-" + org;
		await admin.query(
			"INSERT INTO admissions.organizations(org_id,slug,display_name,region,status) VALUES($1,$2,'Race test','IN','TRIAL')",
			[org, slug],
		);
		await admin.query(
			"INSERT INTO admissions.users(id,issuer,subject,verified_email,display_name) VALUES($1,'race',$2,'race@example.invalid','Fixture')",
			[org, slug],
		);
		await admin.query(
			"INSERT INTO admissions.memberships(org_id,id,user_id,role,status) VALUES($1,$1,$1,'OWNER','ACTIVE')",
			[org],
		);
		await admin.query(
			"INSERT INTO admissions.branches(org_id,id,name,city) VALUES($1,$1,'Main','Nashik')",
			[org],
		);
		await admin.query(
			"INSERT INTO admissions.branch_counsellors VALUES($1,$1,$1,'Fixture')",
			[org],
		);
		await admin.query(
			"INSERT INTO admissions.courses(org_id,id,branch_id,code,name) VALUES($1,$2,$1,'TEST','Demo')",
			[org, courseId],
		);
		await admin.query(
			`INSERT INTO admissions.course_versions(org_id,id,course_id,revision,status,title,description,price_paise,fee_terms,duration_hours,mode,language,prerequisites,refund_policy,valid_from,valid_to,approved_by,approved_at)
 VALUES($1,$2,$3,1,'PUBLISHED','Demo','Fixture',100,'Inclusive',1,'Online','Hindi','None','Review',now(),now()+interval '100 years',$1,now())`,
			[org, revision, courseId],
		);
		await admin.query(
			"UPDATE admissions.courses SET current_published_version_id=$1 WHERE id=$2",
			[revision, courseId],
		);
		const leads = Array.from({ length: 10 }, () => randomUUID());
		await admin.query(
			"INSERT INTO admissions.contacts(org_id,id,adult_status) SELECT $1,x,'CONFIRMED_ADULT' FROM unnest($2::uuid[]) x",
			[org, leads],
		);
		await admin.query(
			"INSERT INTO admissions.leads(org_id,id,contact_id,branch_id,course_id,assigned_membership_id,stage) SELECT $1,x,x,$1,$3,$1,'QUALIFIED' FROM unnest($2::uuid[]) x",
			[org, leads, courseId],
		);
		const call = (
			op: "schedule" | "hold" | "confirm",
			data: unknown,
			key = randomUUID(),
			booking?: string,
		) =>
			withMembership(
				pool,
				{ issuer: "race", subject: slug },
				slug,
				(db, m) =>
					book(
						db,
						m,
						op,
						data,
						key,
						op === "schedule" ? undefined : '"1"',
						randomUUID(),
						booking,
					),
				"command",
			);
		const session = {
			courseId,
			room: "Lab 1",
			start: "2098-01-01T09:00",
			end: "2098-01-01T10:00",
			capacity: 1,
		};
		const slot = await call("schedule", session);
		await expect(
			call("schedule", { ...session, room: "lab   1" }),
		).rejects.toMatchObject({ code: "23P01" });
		const reserve = (leadId: string) =>
			call("hold", { sessionId: slot.id, leadId, leadVersion: 1 });
		const results = await Promise.allSettled(leads.map(reserve));
		const wins = results.filter((r) => r.status === "fulfilled");
		expect(wins).toHaveLength(1);
		expect(
			results.filter(
				(r) => r.status === "rejected" && r.reason.message === "CAPACITY",
			),
		).toHaveLength(9);
		const held = wins[0]?.value;
		if (!held) throw Error("Missing hold");
		const proof = { customerConfirmed: true };
		const expired = await admin.query(
			"UPDATE admissions.bookings SET hold_expires_at=now()-interval '1 second' WHERE id=$1 RETURNING lead_id",
			[held.id],
		);
		await expect(call("confirm", proof, randomUUID(), held.id)).rejects.toThrow(
			"BOOKING_STALE",
		);
		const replacement = await reserve(expired.rows[0].lead_id);
		const command = randomUUID();
		await expect(
			call("confirm", { customerConfirmed: false }, command, replacement.id),
		).rejects.toThrow("INVALID_BOOKING");
		const confirmed = await call("confirm", proof, command, replacement.id);
		expect(await call("confirm", proof, command, replacement.id)).toEqual(
			confirmed,
		);
		expect(
			(
				await admin.query(
					"SELECT status FROM admissions.bookings WHERE org_id=$1 ORDER BY status",
					[org],
				)
			).rows,
		).toEqual([{ status: "CONFIRMED" }, { status: "EXPIRED" }]);
		expect(
			(
				await admin.query(
					"SELECT FROM admissions.booking_reminders WHERE org_id=$1",
					[org],
				)
			).rowCount,
		).toBe(1);
		expect(
			(
				await admin.query(
					"SELECT FROM admissions.outbox_events WHERE org_id=$1 AND event_type='booking.confirmed.v1'",
					[org],
				)
			).rowCount,
		).toBe(1);
	} finally {
		await admin.end();
		await pool.end();
	}
}, 30000);
