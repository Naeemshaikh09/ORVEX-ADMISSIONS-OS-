import { z } from "zod";
export const claims = {
	PROJECTS: "Practical projects",
	LAB_ACCESS: "Lab access",
	MENTOR_SESSIONS: "Mentor sessions",
} as const;
const localTime = z.iso
	.datetime({ local: true, precision: -1 })
	.refine((v) => v.length === 16 && v.slice(0, 4) >= "2000");
export const batch = z
	.strictObject({
		start: localTime,
		end: localTime,
		capacity: z.number().int().min(1).max(2147483647),
	})
	.refine((v) => v.start < v.end);
const fact = z
	.string()
	.trim()
	.min(1)
	.max(500)
	.refine((value) => !value.includes("\0"));
export const draft = z.strictObject({
	claims: z
		.array(z.enum(["PROJECTS", "LAB_ACCESS", "MENTOR_SESSIONS"]))
		.max(3)
		.refine((items) => new Set(items).size === items.length)
		.default([]),
	branchId: z.uuid(),
	code: z
		.string()
		.trim()
		.toUpperCase()
		.regex(/^[A-Z0-9][A-Z0-9_-]{0,31}$/),
	title: fact.max(120),
	description: fact,
	pricePaise: z.string().regex(/^(0|[1-9]\d{0,11})$/),
	feeTerms: fact,
	durationHours: z.number().int().positive().max(100000),
	mode: z.enum(["Classroom", "Online", "Hybrid"]),
	language: fact.max(80),
	prerequisites: fact,
	refundPolicy: fact,
	validThrough: z.iso
		.date()
		.refine((v) => v >= "2000-01-01" && v < "9999-12-31"),
});
export const keySchema = z.uuidv4();
export const publish = z.strictObject({
	courseId: z.uuid(),
	version: z.number().int().positive().max(2147483646),
});
export type CourseDraft = z.infer<typeof draft>;
export type Catalogue = {
	branches: { id: string; name: string }[];
	courses: (CourseDraft & {
		id: string;
		version: number;
		revision: number;
		currentRevision: number | null;
		currentFee: string | null;
		batches: {
			id: string;
			start: string;
			end: string;
			capacity: number;
			revision: number;
			mode: string;
		}[];
		branch: string;
		status: "Draft" | "Published" | "Expired";
	})[];
};
export function paise(value: string) {
	if (!/^\d{1,10}(\.\d{1,2})?$/.test(value))
		throw Error("Enter rupees with at most two decimal places.");
	const [whole, fraction = ""] = value.split(".");
	return BigInt(`${whole}${fraction.padEnd(2, "0")}`).toString();
}
