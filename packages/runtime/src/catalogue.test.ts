import { expect, test } from "vitest";
import { batch, draft, paise } from "./catalogue.js";
test("schedule accepts minute precision IST input only and integral seats", () => {
	const item = {
		start: "2030-02-01T14:00",
		end: "2030-02-01T14:30",
		capacity: 15,
	};
	expect(batch.parse(item)).toEqual(item);
	for (const bad of [
		{ capacity: 1.5 },
		{ capacity: 0 },
		{ end: item.start },
		{ start: "2030-02-01T14:00Z" },
		{ branchId: "untrusted" },
	]) {
		expect(batch.safeParse({ ...item, ...bad }).success).toBe(false);
	}
});
test("features are allowlisted, unique and never free-form guarantees", () => {
	expect(draft.shape.claims.parse(["PROJECTS", "LAB_ACCESS"])).toHaveLength(2);
	expect(draft.shape.claims.safeParse(["JOB_GUARANTEE"]).success).toBe(false);
	expect(draft.shape.claims.safeParse(["PROJECTS", "PROJECTS"]).success).toBe(
		false,
	);
});
test("exact paise conversion rejects rounding and exponents", () => {
	expect(paise("0.01")).toBe("1");
	expect(paise("10250.05")).toBe("1025005");
	expect(paise("10.1")).toBe("1010");
	for (const bad of ["1.111", "-5", "1e3", "NaN", "", " 1"])
		expect(() => paise(bad)).toThrow();
});
test("course commands never accept tenant or approval fields", () => {
	const input = {
		branchId: "aaaa1111-1111-4111-8111-111111111111",
		code: "test",
		title: "Fiction",
		description: "Local",
		pricePaise: "11",
		feeTerms: "Includes tax",
		durationHours: 1,
		mode: "Online",
		language: "Hindi",
		prerequisites: "None",
		refundPolicy: "Review",
		validThrough: "2099-02-28",
	};
	expect(draft.parse(input).code).toBe("TEST");
	for (const bad of [
		{ orgId: "other" },
		{ approved: true },
		{ pricePaise: "1.1" },
		{ validThrough: "2099-02-29" },
		{ durationHours: 0 },
	])
		expect(draft.safeParse({ ...input, ...bad }).success).toBe(false);
});
