import { z } from "zod";
export const pilotRequest = z.strictObject({
	organization: z.string().trim().min(2).max(100),
	name: z.string().trim().min(2).max(80),
	email: z
		.email()
		.max(150)
		.refine((v) => v.toLowerCase().endsWith("@example.invalid")),
	city: z.string().trim().min(2).max(80),
	process: z.enum(["Spreadsheet", "CRM", "Paper records", "Other"]),
	consent: z.literal(true),
	notice: z.literal("pilot-demo-v1"),
});
