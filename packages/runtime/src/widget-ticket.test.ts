import { expect, test } from "vitest";
import { ticketStore } from "./widget-ticket.js";
const origin = "http://127.0.0.1:3000/";
test("frame authority binds the configured site and exact origin", () => {
	const store = ticketStore();
	for (const bad of [
		undefined,
		"null",
		`${origin}wrong`,
		"https://127.0.0.1:3000/",
		"http://127.0.0.1:3200/",
	])
		expect(store.issue("northstar", bad)).toBeNull();
	expect(store.issue("__proto__", origin)).toBeNull();
	expect(store.issue("vertex", origin)).toBeNull();
});
test("tickets reject alterations, other processes, replay and exact expiry", () => {
	let time = 0;
	const store = ticketStore(() => time);
	const first = store.issue("northstar", origin);
	const second = store.issue("northstar", origin);
	if (!first || !second) throw Error("Expected demo tickets");
	expect(
		store.consume(first.ticket.slice(0, 44) + second.ticket.slice(44)),
	).toBeNull();
	expect(ticketStore().consume(first.ticket)).toBeNull();
	expect(store.consume(first.ticket)).toEqual(first.site);
	expect(store.consume(first.ticket)).toBeNull();
	time = 60000;
	expect(store.consume(second.ticket)).toBeNull();
});
