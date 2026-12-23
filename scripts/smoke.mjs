import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

const project = "orvex-smoke-" + randomUUID();
const env = {
	...process.env,
	POSTGRES_PASSWORD: randomUUID(),
	ORVEX_APP_PASSWORD: randomUUID(),
	ORVEX_WORKER_PASSWORD: randomUUID(),
	ORVEX_CONTACT_KEY: randomUUID() + randomUUID(),
	ORVEX_AUTH_PASSWORD: randomUUID(),
	ORVEX_DEMO_PASSWORD: randomUUID(),
	ORVEX_COUNSELLOR_PASSWORD: randomUUID(),
	ORVEX_INVITEE_PASSWORD: randomUUID(),
	KC_BOOTSTRAP_ADMIN_PASSWORD: randomUUID(),
	MINIO_ROOT_PASSWORD: randomUUID(),
};
function compose(...args) {
	return execFileSync("docker", ["compose", "-p", project, ...args], {
		env,
		encoding: "utf8",
		stdio: ["ignore", "pipe", "inherit"],
	}).trim();
}
const storage = process.argv.includes("--with-storage");
const services = ["db", "redis", "identity", "mail"];
if (storage) services.push("storage");
compose("config", "--quiet");
try {
	compose("up", "-d", "--wait", "--wait-timeout", "120", ...services);
	const tables = compose(
		"exec",
		"-T",
		"db",
		"psql",
		"-U",
		"postgres",
		"-d",
		"orvex",
		"-Atc",
		"select count(*) from pg_class where relnamespace='admissions'::regnamespace and relforcerowsecurity and relrowsecurity",
	);
	if (tables !== "30") throw new Error("Unexpected RLS table count");
	if (
		compose(
			"exec",
			"-T",
			"db",
			"psql",
			"-U",
			"postgres",
			"-d",
			"orvex",
			"-Atc",
			"SELECT count(*) FROM pg_class WHERE relnamespace='admissions'::regnamespace AND relname IN ('conversations','thread_entries') AND relrowsecurity AND relforcerowsecurity",
		) !== "2"
	)
		throw Error("Missing inbox row security");
	const password = randomUUID();
	execFileSync(
		"docker",
		[
			"compose",
			"-p",
			project,
			"exec",
			"-T",
			"db",
			"psql",
			"-U",
			"postgres",
			"-d",
			"orvex",
			"-v",
			"ON_ERROR_STOP=1",
		],
		{
			env,
			input: `CREATE ROLE smoke_app LOGIN PASSWORD '${password}' IN ROLE orvex_app;
		INSERT INTO admissions.memberships(org_id,user_id,role,status)
		SELECT org_id,'11111111-1111-4111-8111-111111111111','OWNER','REVOKED' FROM admissions.organizations WHERE slug='vertex';`,
		},
	);
	execFileSync(
		process.execPath,
		["node_modules/vitest/vitest.mjs", "run", "membership.integration.test.ts","booking.integration.test.ts"],
		{
			env: { ...process.env, ORVEX_SMOKE_PASSWORD: password,SMOKE_ADMIN_PASSWORD:env.POSTGRES_PASSWORD },
			stdio: "inherit",
		},
	);
	if (compose("exec", "-T", "redis", "redis-cli", "ping") !== "PONG")
		throw new Error("Redis unavailable");
	const urls = [
		"58025/api/v1/messages",
		"58080/realms/orvex/.well-known/openid-configuration",
	];
	if (storage) urls.push("59000/minio/health/live");
	for (const url of urls) {
		for (let i = 0; i < 240; i++) {
			const response = await fetch("http://127.0.0.1:" + url, {
				signal: AbortSignal.timeout(2000),
			}).catch(() => null);
			await response?.body?.cancel();
			if (response?.ok) break;
			if (i === 239) throw new Error("Not ready: " + url);
			await delay(1000);
		}
	}
	console.log("Verified:", services.join(", "));
	if (process.argv.includes("--auth")) {
		execFileSync(
			process.execPath,
			["--import", "tsx", "scripts/auth-check.mjs"],
			{ env: { ...env, COMPOSE_PROJECT_NAME: project }, stdio: "inherit" },
		);
	}
} finally {
	compose("down", "--volumes");
}
