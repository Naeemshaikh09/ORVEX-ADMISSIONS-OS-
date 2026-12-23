import { z } from "zod";
export const privacyIntake = z.strictObject({
	kind: z.enum(["ACCESS", "EXPORT", "ERASE", "RECTIFY"]),
});
export const privacyReview = z.strictObject({
	action: z.literal("begin_review"),
});
export const privacyQueue = z.array(
	privacyIntake.extend({
		id: z.uuid(),
		lead: z.uuid(),
		version: z.number().int().positive(),
		created: z.iso.datetime({ offset: true }),
		reviewed: z.iso.datetime({ offset: true }).nullable(),
	}),
);
