import { expect, test } from "vitest";
import { command, moves } from "./leads.js";
const sample = {
	action: "create",
	adult: true,
	contact: " Demo@Example.invalid ",
	course: "11111111-1111-4111-8111-111111111111",
	owner: "22222222-2222-4222-8222-222222222222",
	due: "2099-01-02T10:10",
	kind: "Review enquiry",
};
test("manual identity normalization", () => {
	expect(command.parse(sample)).toMatchObject({
		contact: { value: "demo@example.invalid" },
	});
	expect(
		command.parse({ ...sample, contact: "+1 202 555 0101" }),
	).toMatchObject({ contact: { value: "+12025550101" } });
});
test("manual entry rejects invalid contacts, unconfirmed age and authority fields", () => {
	for (const bad of [
		{ contact: "bad" },
		{ adult: false },
		{ adult: undefined },
		{ orgId: "other" },
		{ stage: "ADMITTED" },
		{ consent: true },
		{ due: "2026-02-30T12:00" },
	])
		expect(command.safeParse({ ...sample, ...bad }).success).toBe(false);
});
test("closed interest cannot advance, qualification cannot regress", () => {
	expect(moves.LOST).toEqual([]);
	expect(moves.DISQUALIFIED).toEqual([]);
	expect(moves.QUALIFIED).not.toContain("CONTACTED");
	expect(
		command.safeParse({ action: "transition", to: "ADMITTED" }).success,
	).toBe(false);
});
test("snooze requires a bounded reason and minute precision", () => {
	const input = {
		action: "snooze",
		due: "2098-01-01T13:00",
		reason: "Requested later review",
	};
	expect(command.safeParse(input).success).toBe(true);
	for (const patch of [
		{ reason: "" },
		{ due: "tomorrow" },
		{ kind: "Review enquiry" },
	])
		expect(command.safeParse({ ...input, ...patch }).success).toBe(false);
});
