import type { Pool, PoolClient } from "pg";

interface Membership {
	org_id: string;
	actor_id: string;
	member_role: string;
}

// Only the server session adapter may supply the verified OIDC identity.
// Membership establishes scope; callers must still check capability and branch.
export async function withMembership<T>(
	pool: Pool,
	identity: Readonly<{ issuer: string; subject: string }>,
	slug: string,
	read: (client: PoolClient, member: Readonly<Membership>) => Promise<T>,
	mode: "read" | "command" = "read",
): Promise<T> {
	const client = await pool.connect();
	let discard = false;
	try {
		await client.query(mode === "read" ? "BEGIN READ ONLY" : "BEGIN");
		const { rows } = await client.query<Membership>(
			"SELECT * FROM admissions.resolve_member($1,$2,$3)",
			[identity.issuer, identity.subject, slug],
		);
		const member = rows[0];
		if (!member || rows.length !== 1) throw new Error("NOT_FOUND");
		await client.query(
			"SELECT set_config('app.org_id',$1,true),set_config('app.actor_id',$2,true)",
			[member.org_id, member.actor_id],
		);
		const result = await read(client, member);
		await client.query("COMMIT");
		return result;
	} catch (error) {
		try {
			await client.query("ROLLBACK");
		} catch {
			discard = true;
		}
		throw error;
	} finally {
		client.release(discard);
	}
}
