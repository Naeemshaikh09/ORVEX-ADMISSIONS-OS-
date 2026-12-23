import { test, expect } from "vitest";
import { setupCommand } from "./setup.js";
import { setupApi } from "./openapi.js";
test("access removal and archival require explicit confirmation", () => {
	for (const action of ["archive", "remove"]) {
		const item = { action, id: "33333333-3333-4333-8333-333333333333" };
		expect(setupCommand.safeParse(item).success).toBe(false);
		expect(setupCommand.safeParse({ ...item, confirmed: true }).success).toBe(
			true,
		);
	}
});
test("daily hours are ordered IST minutes and disallow scope injection", () => {
	const branch = {
		action: "create",
		name: "East",
		city: "Nashik",
		opens: "09:30",
		closes: "17:00",
	};
	expect(setupCommand.safeParse(branch).success).toBe(true);
	for (const patch of [
		{ org_id: "other" },
		{ closes: "09:30" },
		{ opens: "25:30" },
		{ opens: "18:00" },
	])
		expect(setupCommand.safeParse({ ...branch, ...patch }).success).toBe(false);
});
test("invitations cannot promote the recipient or override email", () => {
	const invite = {
		action: "invite",
		id: "33333333-3333-4333-8333-333333333333",
	};
	expect(setupCommand.safeParse(invite).success).toBe(true);
	for (const patch of [{ role: "OWNER" }, { email: "other@example.invalid" }])
		expect(setupCommand.safeParse({ ...invite, ...patch }).success).toBe(false);
});
test("setup OpenAPI uses strict source contracts", () => {
	const schema =
		setupApi.paths["/orgs/{slug}/setup"].post.requestBody.content[
			"application/json"
		].schema;
	expect(JSON.stringify(schema)).toContain('"additionalProperties":false');
});
import { readFileSync } from "node:fs";
test("committed OpenAPI matches the Zod setup contract", () => {
	const artifact = new URL("../../../spec/openapi.json", import.meta.url);
	expect(JSON.parse(readFileSync(artifact, "utf8"))).toEqual(
		JSON.parse(JSON.stringify(setupApi)),
	);
});
