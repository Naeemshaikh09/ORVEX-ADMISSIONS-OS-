import { z } from "zod";
const label = z
	.string()
	.trim()
	.min(2)
	.max(80)
	.refine((s) => !s.includes("\0"));
const hours = {
	opens: z.iso.time({ precision: -1 }),
	closes: z.iso.time({ precision: -1 }),
};
export const setupCommand = z
	.discriminatedUnion("action", [
		z.strictObject({
			action: z.literal("create"),
			name: label,
			city: label,
			...hours,
		}),
		z.strictObject({ action: z.literal("hours"), id: z.uuid(), ...hours }),
		z.strictObject({ action: z.literal("invite"), id: z.uuid() }),
		z.strictObject({ action: z.literal("revoke"), id: z.uuid() }),
		z.strictObject({
			action: z.literal("remove"),
			id: z.uuid(),
			confirmed: z.literal(true),
		}),
		z.strictObject({
			action: z.literal("archive"),
			id: z.uuid(),
			confirmed: z.literal(true),
		}),
	])
	.refine((v) => !("opens" in v) || v.opens < v.closes);
export const setupState = z.strictObject({
	team: z.array(
		z.strictObject({
			id: z.uuid(),
			label: z.string(),
			branches: z.string(),
			version: z.number().int(),
			status: z.enum(["ACTIVE", "REVOKED"]),
			open: z.number().int(),
		}),
	),
	archived: z.array(z.string()),
	name: z.string(),
	branches: z.array(
		z.strictObject({
			id: z.uuid(),
			name: z.string(),
			city: z.string(),
			version: z.number().int(),
			opens: z.string().nullable(),
			closes: z.string().nullable(),
		}),
	),
	invitations: z.array(
		z.strictObject({
			id: z.uuid(),
			branch: z.string(),
			version: z.number().int(),
			status: z.enum(["Accepted", "Pending", "Expired", "Revoked"]),
			expires: z.string(),
		}),
	),
	published: z.number().int(),
});
export type Setup = z.infer<typeof setupState>;
export const result = z.strictObject({
	id: z.uuid(),
	version: z.number().int(),
	code: z.string().optional(),
});
