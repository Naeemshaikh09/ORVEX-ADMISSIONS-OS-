import { expect, test } from "vitest";
import { webRequest } from "./leads.js";

const sample = {
	course: "11111111-1111-4111-8111-111111111111",
	adult: true,
	consent: true,
	notice: "web-demo-v1",
	contact: "demo@example.invalid",
};
test("web demo restricts contact to the fictional mail domain", () => {
	expect(webRequest.safeParse(sample).success).toBe(true);
	for (const contact of [
		"demo@example.com",
		"demo@other.invalid",
		"demo@example.invalid.com",
	])
		expect(webRequest.safeParse({ ...sample, contact }).success).toBe(false);
});
test("adult and specific permission required; caller cannot set staff or workspace", () => {
	for (const bad of [
		{ adult: false },
		{ adult: undefined },
		{ consent: false },
		{ consent: "true" },
		{ notice: "old" },
		{ owner: sample.course },
		{ org_id: sample.course },
		{ marketing: true },
	]) {
		expect(webRequest.safeParse({ ...sample, ...bad }).success).toBe(false);
	}
});
