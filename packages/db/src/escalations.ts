import { randomUUID } from "node:crypto";
import type { Pool } from "pg";

export async function escalateDue(pool: Pool) {
	const routes = await pool.query<{ org_id: string; id: string }>(
		"SELECT * FROM admissions.due_routes()",
	);
	for (const { org_id, id } of routes.rows) {
		const db = await pool.connect();
		try {
			await db.query("BEGIN");
			await db.query("SELECT set_config('app.org_id',$1,true)", [org_id]);
			const changed = await db.query<{ version: number }>(
				`UPDATE admissions.tasks
 SET escalated_at=now(),updated_at=now(),version=version+1
 WHERE id=$1 AND status='OPEN' AND due_at<now() AND escalated_at IS NULL RETURNING version`,
				[id],
			);
			if (changed.rows[0]) {
				const request = randomUUID();
				const actor = randomUUID();
				await db.query(
					"INSERT INTO admissions.audit_events(org_id,actor_kind,actor_id,action,object_type,object_id,result,correlation_id) VALUES($1,'WORKER',$2,'task.escalated','task',$3,'OK',$4)",
					[org_id, actor, id, request],
				);
				await db.query(
					"INSERT INTO admissions.outbox_events(org_id,event_type,schema_version,aggregate_type,aggregate_id,aggregate_version,actor_ref,correlation_id) VALUES($1,'task.escalated.v1',1,'task',$2,$3,$4,$5)",
					[org_id, id, changed.rows[0].version, actor, request],
				);
			}
			await db.query("COMMIT");
		} catch (error) {
			db.release(true);
			throw error;
		}
		db.release();
	}
}
