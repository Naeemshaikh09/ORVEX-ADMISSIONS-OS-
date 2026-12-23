import { createCipheriv, createHmac, randomBytes } from "node:crypto";
import type { Pool } from "pg";
import { pilotRequest } from "../../runtime/src/pilot.js";
import { keySchema } from "../../runtime/src/catalogue.js";
export async function recordPilot(pool: Pool, key: string, body: unknown) {
	const input = pilotRequest.safeParse(body);
	if (!input.success || !keySchema.safeParse(key).success)
		throw Error("PILOT_INPUT");
	const secret = process.env.ORVEX_CONTACT_KEY;
	if (!secret || secret.length < 32) throw Error("CONTACT_KEY");
	const raw = JSON.stringify(input.data);
	const digest = createHmac("sha256", secret)
		.update("pilot-validation:")
		.update(raw)
		.digest("hex");
	const iv = randomBytes(12);
	const cipher = createCipheriv(
		"aes-256-gcm",
		createHmac("sha256", secret).update("pilot-storage").digest(),
		iv,
	);
	cipher.setAAD(Buffer.from(key));
	const payload = Buffer.concat([
		iv,
		cipher.update(raw, "utf8"),
		cipher.final(),
		cipher.getAuthTag(),
	]);
	const saved = await pool.query<{ reference: string }>(
		"INSERT INTO admissions.pilot_requests(request_key,fingerprint,encrypted_payload,notice) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING reference",
		[key, digest, payload, input.data.notice],
	);
	if (saved.rows[0]) return saved.rows[0];
	const existing = await pool.query<{ reference: string }>(
		"SELECT reference FROM admissions.pilot_requests WHERE request_key=$1 AND fingerprint=$2",
		[key, digest],
	);
	if (!existing.rows[0]) throw Error("CONFLICT");
	return existing.rows[0];
}
