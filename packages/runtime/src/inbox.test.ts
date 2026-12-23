import { test, expect } from "vitest";
import { threadAction, visitorReplies, wantsStop } from "./inbox.js";
test("messages require a valid epoch and bounded plain text", () => {
	const input = { action: "NOTE", epoch: 1, text: "  private  " };
	expect(threadAction.parse(input)).toMatchObject({ text: "private" });
	for (const patch of [
		{ text: " " },
		{ text: "x".repeat(2001) },
		{ epoch: 0 },
		{ tenant: "other" },
		{ action: "TAKEOVER" },
		{ actorId: "admin" },
	]) {
		expect(threadAction.safeParse({ ...input, ...patch }).success).toBe(false);
	}
});
test("visitor responses reject internal fields", () => {
	const message = {
		author: "Staff",
		text: "Demo",
		at: "2030-01-01T00:00:00.000Z",
	};
	expect(visitorReplies.safeParse([message]).success).toBe(true);
	expect(visitorReplies.safeParse([{ ...message, kind: "NOTE" }]).success).toBe(
		false,
	);
});
test("multilingual opt-outs are handled before visitor text is saved", () => {
	for (const value of [
		"STOP!",
		"please unsubscribe",
		"band karo",
		"mat bhejo",
		"बंद करो",
		"नको पाठवू",
		"पाठवू नका",
	])
		expect(wantsStop(value)).toBe(true);
	expect(wantsStop("Can I study nonstop?")).toBe(false);
});
