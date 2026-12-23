import pg from "pg";
import { test, expect } from "vitest";
import { withMembership } from "../src/membership.js";

test("active membership only; scope cleared on commit and rollback", async () => {
	const password = process.env.ORVEX_SMOKE_PASSWORD;
	if (!password) throw new Error("Run via scripts/smoke.mjs");
	const pool = new pg.Pool({
		host: "127.0.0.1",
		port: 55432,
		database: "orvex",
		user: "smoke_app",
		password,
		max: 1,
		connectionTimeoutMillis: 3000,
	});
	const identity = {
		issuer: "http://127.0.0.1:58080/realms/orvex",
		subject: "11111111-1111-4111-8111-111111111111",
	};
	const sql = "SELECT slug FROM admissions.organizations";
	try {
		const visible = await withMembership(
			pool,
			identity,
			"northstar",
			async (client, member) => {
				expect(member.member_role).toBe("OWNER");
				return (await client.query(sql)).rows;
			},
		);
		expect(visible).toEqual([{ slug: "northstar" }]);
		expect((await pool.query(sql)).rows).toEqual([]);
		for (const [who, slug] of [
			[identity, "vertex"],
			[identity, "unknown"],
			[{ ...identity, issuer: "wrong" }, "northstar"],
			[{ ...identity, subject: "unknown" }, "northstar"],
		] as const) {
			await expect(
				withMembership(pool, who, slug, async () => true),
			).rejects.toThrow("NOT_FOUND");
		}
		await expect(
			withMembership(pool, identity, "northstar", async () => {
				throw new Error("rollback");
			}),
		).rejects.toThrow("rollback");
		expect((await pool.query(sql)).rows).toEqual([]);
	} finally {
		await pool.end();
	}
}, 15000);
