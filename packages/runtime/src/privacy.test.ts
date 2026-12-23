import { test, expect } from "vitest";
import { privacyIntake, privacyReview } from "./privacy.js";
import { command } from "./leads.js";
test("privacy intake accepts only a request kind, never authority or identity", () => {
	for (const kind of ["ACCESS", "EXPORT", "RECTIFY", "ERASE"])
		expect(privacyIntake.safeParse({ kind }).success).toBe(true);
	for (const extra of [
		{ orgId: "other" },
		{ lead: "other" },
		{ verified: true },
		{ contact: "other" },
		{ kind: "DELETE_NOW" },
	])
		expect(privacyIntake.safeParse({ kind: "ACCESS", ...extra }).success).toBe(
			false,
		);
});
test("a review cannot imply verification or completion", () => {
	expect(privacyReview.safeParse({ action: "begin_review" }).success).toBe(
		true,
	);
	expect(
		privacyReview.safeParse({ action: "begin_review", verified: true }).success,
	).toBe(false);
	expect(privacyReview.safeParse({ action: "erase" }).success).toBe(false);
});
test("suppression requires explicit confirmation and cannot be toggled back", () => {
	expect(command.safeParse({ action: "optout", confirmed: true }).success).toBe(
		true,
	);
	expect(
		command.safeParse({ action: "optout", confirmed: false }).success,
	).toBe(false);
	expect(
		command.safeParse({ action: "resubscribe", confirmed: true }).success,
	).toBe(false);
});
