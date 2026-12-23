import { expect, test } from "vitest";
import { localConfig, logLine, traced } from "./index.js";

test("local defaults are off and secrets stay out of config", () => {
	const cfg = localConfig({ NODE_ENV: "test", TOKEN: "hidden" });
	expect(cfg.AGENT_MODE_DEFAULT).toBe("OFF");
	expect(cfg.LLM_PROVIDER).toBe("mock");
	expect(cfg).not.toHaveProperty("TOKEN");
});
test.each([
	"FEATURE_WHATSAPP_LIVE",
	"FEATURE_BILLING_LIVE",
	"FEATURE_CALENDAR_LIVE",
])("reject %s", (key) => {
	expect(() =>
		localConfig({ NODE_ENV: "development", [key]: "true" }),
	).toThrow();
});
test("reject production", () => {
	expect(() => localConfig({ NODE_ENV: "production" })).toThrow();
});
test("only emit approved fields", () => {
	const safe = {
		service: "api",
		operation: "startup",
		outcome: "ok",
		requestId: "12345678-1234-4234-8234-123456789012",
	} as const;
	const unsafe = {
		...safe,
		body: "private",
		headers: { authorization: "secret" },
	};
	expect(JSON.parse(logLine(unsafe))).toEqual(safe);
	expect(logLine({ ...unsafe, requestId: "private" })).not.toContain("private");
});
test("tracing preserves failures", async () => {
	const error = new Error("test");
	await expect(
		traced("readiness", async () => {
			throw error;
		}),
	).rejects.toBe(error);
});
