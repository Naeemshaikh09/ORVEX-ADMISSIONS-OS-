import pg from "pg";
import { escalateDue } from "../../packages/db/src/escalations.js";
import { setTimeout as delay } from "node:timers/promises";
import { drainSimulations } from "../../packages/db/src/simulations.js";
import { localConfig } from "../../packages/runtime/src/index.js";

localConfig(process.env);
const password = process.env.ORVEX_WORKER_PASSWORD;
if (!password) throw Error("Missing local worker password");
const pool = new pg.Pool({
	host: "127.0.0.1",
	port: 55432,
	user: "local_worker",
	database: "orvex",
	password,
	connectionTimeoutMillis: 3000,
});
let running = true;
process.once("SIGINT", () => {
	running = false;
});
process.once("SIGTERM", () => {
	running = false;
});
pool.on("error", () => console.error("Worker connection lost"));
while (running) {
	try {
		await escalateDue(pool);
	} catch {
		console.error("Task escalation unavailable");
	}
	try {
		await drainSimulations(pool);
	} catch {
		console.error("Simulation queue unavailable");
		await delay(3000);
	}
	await delay(1000);
}
await pool.end();
