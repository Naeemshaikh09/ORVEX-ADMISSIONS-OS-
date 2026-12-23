import { z } from "zod";
import { parsePhoneNumberFromString } from "libphonenumber-js/max";
export const outcomes = {
	CONTACTED: "Course details discussed on a call",
	QUALIFIED: "Adult eligibility, interest and prerequisites confirmed",
	LOST: "Prospect declined",
	DISQUALIFIED: "Prerequisites not met",
} as const;
export type Stage = "NEW" | "DEMO_BOOKED" | keyof typeof outcomes;
export const moves: Record<Stage, (keyof typeof outcomes)[]> = {
	NEW: ["CONTACTED", "QUALIFIED", "LOST", "DISQUALIFIED"],
	CONTACTED: ["QUALIFIED", "LOST", "DISQUALIFIED"],
	QUALIFIED: ["LOST", "DISQUALIFIED"],
	DEMO_BOOKED: [],
	LOST: [],
	DISQUALIFIED: [],
};
export const kinds = [
	"Review enquiry",
	"Discuss course",
	"Review demo options",
] as const;
const task = {
	kind: z.enum(kinds),
	due: z.iso
		.datetime({ local: true, precision: -1 })
		.refine((v) => v.length === 16 && v.slice(0, 4) >= "2000"),
};
const contact = z
	.string()
	.trim()
	.max(254)
	.transform((s, ctx) => {
		if (z.email().safeParse(s).success)
			return { type: "EMAIL", value: s.toLowerCase() };
		const phone = parsePhoneNumberFromString(s, {
			defaultCountry: "IN",
			extract: false,
		});
		if (phone?.isValid() && !phone.ext)
			return { type: "PHONE", value: phone.number };
		ctx.addIssue({ code: "custom", message: "Invalid email or phone" });
		return z.NEVER;
	});
export const webRequest = z.strictObject({
	course: z.uuid(),
	contact: z
		.email()
		.max(150)
		.refine((v) => v.toLowerCase().endsWith("@example.invalid")),
	adult: z.literal(true),
	consent: z.literal(true),
	notice: z.literal("web-demo-v1"),
});
export const command = z.discriminatedUnion("action", [
	z.strictObject({ action: z.literal("optout"), confirmed: z.literal(true) }),
	z.strictObject({
		action: z.literal("snooze"),
		due: task.due,
		reason: z.enum([
			"Requested later review",
			"Waiting for course details",
			"Staff scheduling conflict",
		]),
	}),
	z.strictObject({ action: z.literal("repeat"), confirmed: z.literal(true) }),
	z.strictObject({
		action: z.literal("create"),
		contact,
		adult: z.literal(true),
		course: z.uuid(),
		owner: z.uuid(),
		...task,
	}),
	z.strictObject({ action: z.literal("assign"), owner: z.uuid() }),
	z.strictObject({
		action: z.literal("transition"),
		to: z.enum(["CONTACTED", "QUALIFIED", "LOST", "DISQUALIFIED"]),
	}),
	z.strictObject({
		action: z.literal("followup"),
		reason: z.enum([
			"Review completed",
			"Discussion completed",
			"Demo options reviewed",
		]),
		...task,
	}),
]);
export type Pipeline = {
	nextCursor: string | null;
	courses: { id: string; branch: string; name: string }[];
	staff: { id: string; branch: string; label: string }[];
	leads: {
		suppressed: boolean;
		source: string;
		id: string;
		version: number;
		stage: Stage;
		contact: string;
		owner: string;
		branch: string;
		label: string;
		course: string;
		kind: string | null;
		due: string | null;
		overdue: boolean;
		escalated: boolean;
		history: { version: number; detail: string; at: string }[];
	}[];
};
