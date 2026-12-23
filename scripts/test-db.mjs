import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

const name = "orvex-check-" + randomUUID();
const docker = (...args) => execFileSync("docker", args, { encoding: "utf8" });
const image = readFileSync("compose.yaml", "utf8").match(
	/image: (pgvector\/pgvector:\S+)/,
)[1];
const id = docker(
	"run",
	"--rm",
	"-d",
	"--network",
	"none",
	"--name",
	name,
	"-e",
	"POSTGRES_HOST_AUTH_METHOD=trust",
	image,
).trim();
try {
	docker(
		"exec",
		id,
		"sh",
		"-ec",
		"for i in $(seq 1 60); do pg_isready -h 127.0.0.1 -U postgres && exit 0; sleep 1; done; exit 1",
	);
	const sql = [
		"CREATE EXTENSION vector; CREATE EXTENSION btree_gist;",
		...[
			"migrations/0001_foundation.sql",
			"migrations/0002_membership.sql",
			"migrations/0003_sessions.sql",
			"migrations/0004_simulations.sql",
			"migrations/0005_catalogue.sql",
			"migrations/0006_batches.sql",
			"migrations/0007_leads.sql",
			"migrations/0008_web.sql",
			"migrations/0009_escalation.sql",
			"migrations/0010_setup.sql",
			"migrations/0011_operations.sql",
			"migrations/0012_privacy.sql",
			"migrations/0013_inbox.sql",
			"migrations/0014_inbox_state.sql",
			"migrations/0015_booking.sql",
			"tests/isolation.sql",
			"tests/catalogue.sql",
			"tests/leads.sql",
			"tests/setup.sql",
		].map((file) => readFileSync("packages/db/" + file, "utf8")),
	].join("\n");
	execFileSync(
		"docker",
		["exec", "-i", id, "psql", "-X", "-U", "postgres", "-v", "ON_ERROR_STOP=1"],
		{ input: sql, stdio: ["pipe", "inherit", "inherit"] },
	);
} finally {
	docker("stop", id);
}
