import { z } from "zod";
const id = z.uuid(),
	version = z.number().int().positive();
const local = z.iso
	.datetime({ local: true, precision: -1 })
	.refine((s) => s.length === 16 && s.slice(0, 4) >= "2000");
const instant = z.iso.datetime({ offset: true });
export const schedule = z
	.strictObject({
		courseId: id,
		room: z
			.string()
			.trim()
			.min(1)
			.max(80)
			.refine((s) => !s.includes("\0"))
			.transform((s) => s.normalize("NFKC").replace(/\s+/g, " ")),
		start: local,
		end: local,
		capacity: version.max(2147483647),
	})
	.refine((v) => v.end > v.start);
export const hold = z.strictObject({
	sessionId: id,
	leadId: id,
	leadVersion: version,
});
export const confirm = z.strictObject({ customerConfirmed: z.literal(true) });
export const agenda = z.strictObject({
	asOf: instant,
	courses: z.array(z.strictObject({ id, name: z.string() })),
	eligible: z.array(
		z.strictObject({ id, version, courseId: id, label: z.string() }),
	),
	sessions: z.array(
		z.strictObject({
			id,
			version,
			courseId: id,
			course: z.string(),
			branch: z.string(),
			room: z.string(),
			start: instant,
			end: instant,
			capacity: version,
			seats: z.array(
				z.strictObject({
					id,
					version,
					leadId: id,
					status: z.enum(["HELD", "CONFIRMED", "ATTENDED"]),
					expires: instant,
				}),
			),
		}),
	),
});
