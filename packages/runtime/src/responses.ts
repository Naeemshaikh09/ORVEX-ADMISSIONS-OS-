import { z } from "zod";
import { draft } from "./catalogue.js";
import { kinds } from "./leads.js";
const string = z.string(),
	id = z.uuid(),
	version = z.number().int().positive(),
	count = z.number().int().nonnegative();
const date = z.iso.datetime({ offset: true });
export const session = z.strictObject({
	name: string,
	role: z.enum(["OWNER", "MANAGER", "COUNSELLOR", "FINANCE", "VIEWER"]),
	csrf: string.min(1),
});
export const saved = z.strictObject({ id, version });
export const summary = z.strictObject({
	asOf: date,
	total: count,
	qualified: count,
	open: count,
	overdue: count,
	escalated: count,
});
export const scenario = z.enum([
	"delivery",
	"duplicate",
	"timeout",
	"disabled",
]);
export const history = z.array(
	z.strictObject({
		id,
		scenario,
		status: z.enum(["QUEUED", "DELIVERED", "UNKNOWN", "BLOCKED"]),
		created_at: date,
	}),
);
export const pipelineResponse = z.strictObject({
	nextCursor: string.nullable(),
	courses: z.array(z.strictObject({ id, branch: id, name: string })),
	staff: z.array(z.strictObject({ id, branch: id, label: string })),
	leads: z.array(
		z.strictObject({
			suppressed: z.boolean(),
			id,
			version,
			stage: z.enum([
				"NEW",
				"CONTACTED",
				"QUALIFIED",
				"DEMO_BOOKED",
				"LOST",
				"DISQUALIFIED",
			]),
			source: z.enum(["MANUAL", "WEB_WIDGET"]),
			contact: string,
			owner: id,
			branch: id,
			label: string,
			course: string,
			kind: z.enum(kinds).nullable(),
			due: date.nullable(),
			overdue: z.boolean(),
			escalated: z.boolean(),
			history: z.array(z.strictObject({ version, detail: string, at: date })),
		}),
	),
});
export const catalogueResponse = z.strictObject({
	branches: z.array(z.strictObject({ id, name: string })),
	courses: z.array(
		draft.extend({
			id,
			version,
			revision: version,
			currentRevision: version.nullable(),
			currentFee: string.nullable(),
			branch: string,
			status: z.enum(["Draft", "Published", "Expired"]),
			batches: z.array(
				z.strictObject({
					id,
					start: date,
					end: date,
					capacity: version,
					revision: version,
					mode: string,
				}),
			),
		}),
	),
});
export const bootstrap = z.strictObject({
	ticket: z.string().regex(/^[\w-]{43}\.[\w-]{43}$/),
});
export const visitor = z.strictObject({
	token: string.min(1),
	courses: z.array(
		z.strictObject({ id, name: string, price: string, terms: string }),
	),
});
export const problem = z.object({
	type: string,
	title: string,
	status: z.number().int(),
	requestId: id,
	code: string.optional(),
	existing: id.optional(),
});
