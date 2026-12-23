import type { Pool, PoolClient } from "pg";

const scenarios = {
	delivery: ["ACCEPTED", "DELIVERED"],
	duplicate: ["ACCEPTED", "DELIVERED", "DELIVERED", "SENT"],
	timeout: ["UNKNOWN"],
	disabled: ["BLOCKED"],
} as const;
type Scenario = keyof typeof scenarios;
export function simulate(scenario: Scenario) {
	const statuses = new Set<string>(scenarios[scenario]);
	if (statuses.has("BLOCKED")) return "BLOCKED";
	if (statuses.has("UNKNOWN")) return "UNKNOWN";
	if (statuses.has("DELIVERED")) return "DELIVERED";
	throw Error("Incomplete fixture");
}

export async function simulationCommand(
	client: PoolClient,
	member: { org_id: string; actor_id: string; member_role: string },
	scenario: string,
	key: string,
	requestId: string,
) {
	if (member.member_role !== "OWNER") throw Error("FORBIDDEN");
	if (
		!Object.hasOwn(scenarios, scenario) ||
		!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
			key,
		)
	)
		throw Error("INVALID");
	const args = [member.org_id, member.actor_id, key, scenario];
	const inserted = await client.query<{ id: string }>(
		"INSERT INTO admissions.simulations(org_id,actor_id,command_key,scenario) VALUES ($1,$2,$3,$4) ON CONFLICT(org_id,actor_id,command_key) DO NOTHING RETURNING id",
		args,
	);
	const id = inserted.rows[0]?.id;
	if (!id) {
		const existing = await client.query<{ id: string }>(
			"SELECT id FROM admissions.simulations WHERE org_id=$1 AND actor_id=$2 AND command_key=$3 AND scenario=$4",
			args,
		);
		if (!existing.rows[0]) throw Error("CONFLICT");
		return existing.rows[0];
	}
	const refs = [member.org_id, id, member.actor_id, requestId];
	await client.query(
		"INSERT INTO admissions.outbox_events(org_id,event_type,schema_version,aggregate_type,aggregate_id,aggregate_version,actor_ref,correlation_id) VALUES ($1,'simulation.requested.v1',1,'simulation',$2,1,$3,$4)",
		refs,
	);
	await client.query(
		"INSERT INTO admissions.audit_events(org_id,object_id,actor_id,correlation_id,actor_kind,action,object_type,result) VALUES ($1,$2,$3,$4,'STAFF','simulation.requested','simulation','QUEUED')",
		refs,
	);
	return { id };
}

export async function listSimulations(client: PoolClient, role: string) {
	if (role !== "OWNER") throw Error("FORBIDDEN");
	const result = await client.query(
		"SELECT id,scenario,status,created_at FROM admissions.simulations ORDER BY created_at DESC,id LIMIT 10",
	);
	return result.rows;
}

// Local fixture only. Lock, projection, audit and consumption commit together.
export async function drainSimulations(pool: Pool) {
	const routes = await pool.query<{ org_id: string; id: string }>(
		"SELECT * FROM admissions.pending_simulations()",
	);
	for (const route of routes.rows) {
		const client = await pool.connect();
		try {
			await client.query("BEGIN");
			await client.query("SELECT set_config('app.org_id',$1,true)", [
				route.org_id,
			]);
			const result = await client.query<{
				aggregate_id: string;
				scenario: Scenario;
				correlation_id: string;
			}>(
				`
 SELECT e.aggregate_id,s.scenario,e.correlation_id FROM admissions.outbox_events e
 JOIN admissions.simulations s ON s.org_id=e.org_id AND s.id=e.aggregate_id AND s.actor_id=e.actor_ref
 WHERE e.id=$1 AND e.event_type='simulation.requested.v1' AND e.schema_version=1
 AND e.aggregate_type='simulation' AND e.aggregate_version=1 AND e.published_at IS NULL
 FOR UPDATE OF e SKIP LOCKED`,
				[route.id],
			);
			const event = result.rows[0];
			if (event) {
				const status = simulate(event.scenario);
				const changed = await client.query(
					"UPDATE admissions.simulations SET status=$1,version=2,updated_at=now() WHERE id=$2 AND version=1",
					[status, event.aggregate_id],
				);
				if (changed.rowCount)
					await client.query(
						"INSERT INTO admissions.audit_events(org_id,object_id,correlation_id,actor_kind,action,object_type,result) VALUES ($1,$2,$3,'WORKER','simulation.completed','simulation',$4)",
						[route.org_id, event.aggregate_id, event.correlation_id, status],
					);
				await client.query(
					"UPDATE admissions.outbox_events SET published_at=now() WHERE id=$1",
					[route.id],
				);
			}
			await client.query("COMMIT");
		} catch (error) {
			client.release(true);
			throw error;
		}
		client.release();
	}
}
