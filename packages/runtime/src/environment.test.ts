import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { expect, test } from "vitest";
import { localConfig } from "./index.js";

const root = new URL("../../../", import.meta.url);
const template = parseEnv(readFileSync(new URL(".env.example", root), "utf8"));

test("local template declares blank bootstrap and runtime credentials", () => {
	const compose = readFileSync(new URL("compose.yaml", root), "utf8");
	const required = Array.from(
		compose.matchAll(/\$\{([A-Z_]+):\?/g),
		(match) => match[1],
	);
	expect(required).toContain("ORVEX_AUTH_PASSWORD");
	expect(required).not.toContain("MINIO_ROOT_PASSWORD");
	for (const name of [
		...required,
		"ORVEX_CONTACT_KEY",
		"MINIO_ROOT_PASSWORD",
	]) {
		if (!name) throw Error("Missing configuration name");
		expect(template[name] === "", name).toBe(true);
	}
});

test("template explicitly disables live effects", () => {
	const { NODE_ENV } = template;
	if (NODE_ENV !== "development") throw Error("Expected development template");
	const config = localConfig({ ...template, NODE_ENV });
	expect(config.NODE_ENV).toBe("development");
	for (const [name, value] of Object.entries(config)) {
		expect(template[name] === value, name).toBe(true);
	}
});
