import { z } from "zod";
import { agenda, schedule, hold, confirm } from "./booking.js";
import {
	inbox,
	threadAction,
	visitorReplies,
	visitorMessage,
} from "./inbox.js";
import { setupCommand, setupState, result } from "./setup.js";
import { batch, draft, keySchema } from "./catalogue.js";
import { command, webRequest, moves } from "./leads.js";
import { pilotRequest } from "./pilot.js";
import { privacyIntake, privacyReview, privacyQueue } from "./privacy.js";
import * as wire from "./responses.js";

function schema(value: z.ZodType, io: "input" | "output" = "input") {
	const { $schema: _dialect, ...json } = z.toJSONSchema(value, { io });
	return json;
}
const json = (value: z.ZodType, io: "input" | "output") => ({
	"application/json": { schema: schema(value, io) },
});
const body = (value: z.ZodType) => ({
	requestBody: { required: true, content: json(value, "input") },
});
const failure = {
	description:
		"Request rejected or unavailable. Duplicate manual enquiries also return the matching lead ID.",
	content: { "application/problem+json": { schema: schema(wire.problem) } },
};
const errors = Object.fromEntries(
	[400, 401, 403, 404, 405, 409, 413, 422, 429, 503].map((n) => [
		n,
		{ $ref: "#/components/responses/Problem" },
	]),
);
const parameter = (
	name: string,
	location: "header" | "query" | "path",
	value: z.ZodType,
	required = true,
) => ({ name, in: location, required, schema: schema(value) });
const header = (name: string) => parameter(name, "header", z.string());
const csrf = header("X-CSRF-Token");
const key = parameter("Idempotency-Key", "header", keySchema);
const match = parameter("If-Match", "header", z.string().regex(/^"[1-9]\d*"$/));
const slug = parameter("slug", "path", z.string().regex(/^[a-z0-9-]+$/));
const org = [slug];
const entity = [slug, parameter("id", "path", z.uuid())];
const pagination = [
	parameter(
		"limit",
		"query",
		z.number().int().min(1).max(100).default(50),
		false,
	),
	parameter("after", "query", z.string().max(512), false),
	parameter(
		"stage",
		"query",
		z.enum([...Object.keys(moves), "OPEN", "OVERDUE", "ESCALATED"]),
		false,
	),
	parameter("id", "query", keySchema, false),
];
const publicAccess = { security: [] };
const widget = [{ url: "http://127.0.0.1:3100/api/v1" }];
const visit = { security: [{ visitor: [] }] };
const etag = {
	ETag: {
		description: "Quoted aggregate version for subsequent If-Match",
		schema: { type: "string" },
	},
};
function operation(
	operationId: string,
	description: string,
	status: number,
	model?: z.ZodType,
	versioned = false,
) {
	return {
		operationId,
		description,
		responses: {
			[status]: {
				description,
				...(model ? { content: json(model, "output") } : {}),
				...(versioned ? { headers: etag } : {}),
			},
			...errors,
		},
	};
}
function write(
	operationId: string,
	description: string,
	status: number,
	input: z.ZodType,
	versioned: boolean,
) {
	return {
		...operation(operationId, description, status, wire.saved, true),
		parameters: versioned ? [csrf, key, match] : [csrf, key],
		...body(input),
	};
}
const [first, ...rest] = command.options.filter(
	(option) => option.shape.action.value !== "create",
);
const creation = command.options.find(
	(option) => option.shape.action.value === "create",
);
if (!first || !creation) throw Error("Missing lead commands");
const changes = z.union([first, ...rest]);
const redirect = operation(
	"login",
	"Start local OIDC authorization code flow with PKCE.",
	302,
);
export const setupApi = {
	openapi: "3.1.0",
	info: {
		title: "ORVEX Admissions OS — local API",
		version: "1.1.0",
		description:
			"Implemented local operations only. Staff access requires current membership; slugs select an authorized workspace. Mutations require the matching browser Origin. Money is integer INR paise encoded as strings. Local scheduling inputs use IST minutes; timestamps include offsets. Public forms accept fictional @example.invalid addresses only.",
	},
	servers: [{ url: "http://127.0.0.1:3000/api/v1" }],
	components: {
		securitySchemes: {
			session: { type: "apiKey", in: "cookie", name: "orvex_session" },
			visitor: {
				type: "apiKey",
				in: "header",
				name: "Authorization",
				description: "Raw ten-minute widget session token, no Bearer prefix.",
			},
		},
		responses: { Problem: failure },
	},
	security: [{ session: [] }],
	paths: {
		"/orgs/{slug}/demo-sessions": {
			parameters: org,
			get: operation(
				"calendar",
				"Owner agenda, room capacity and eligible leads.",
				200,
				agenda,
			),
			post: write(
				"scheduleDemo",
				"Open a room session in IST.",
				201,
				schedule,
				false,
			),
		},
		"/orgs/{slug}/bookings/holds": {
			parameters: org,
			post: write(
				"holdSeat",
				"Hold a qualified lead's seat for up to five minutes. If-Match uses session version.",
				201,
				hold,
				true,
			),
		},
		"/orgs/{slug}/bookings/{id}/confirm": {
			parameters: entity,
			post: write(
				"confirmSeat",
				"Confirm with explicit learner evidence and the hold version.",
				200,
				confirm,
				true,
			),
		},
		"/orgs/{slug}/events": {
			parameters: org,
			get: {
				operationId: "inboxEvents",
				description:
					"Authorized inbox invalidations only; re-fetch conversations after a changed opaque cursor.",
				parameters: [{ ...header("Last-Event-ID"), required: false }],
				responses: {
					"200": {
						description: "Short-lived event stream",
						content: { "text/event-stream": { schema: { type: "string" } } },
					},
					...errors,
				},
			},
		},
		"/orgs/{slug}/conversations": {
			parameters: org,
			get: operation(
				"inbox",
				"Most recent 50 web conversations for owner or assigned counsellor.",
				200,
				inbox,
			),
		},
		"/orgs/{slug}/conversations/{id}": {
			parameters: entity,
			post: write(
				"changeConversation",
				"Take control, release, add staff-only note or post a local reply while holding control. Epoch and version required.",
				200,
				threadAction,
				true,
			),
		},
		"/public/widget/messages": {
			servers: widget,
			post: {
				...visit,
				...operation(
					"postVisitorMessage",
					"Submit one visitor message per commandId or withdraw web permission.",
					200,
					z.strictObject({ withdrawn: z.boolean() }),
				),
				...body(visitorMessage),
			},
			get: {
				...visit,
				...operation(
					"readReplies",
					"Current visit's messages and staff replies. No internal notes or delivery acknowledgement.",
					200,
					visitorReplies,
				),
			},
		},
		"/public/widget/privacy-requests": {
			servers: widget,
			post: {
				...visit,
				...operation(
					"requestPrivacy",
					"Record one unverified request per visit and kind after intake. No automatic export or deletion.",
					204,
				),
				...body(privacyIntake),
			},
		},
		"/orgs/{slug}/privacy-requests": {
			parameters: org,
			get: operation(
				"listPrivacy",
				"Owner queue, unreviewed first, up to 50 requests.",
				200,
				privacyQueue,
			),
		},
		"/orgs/{slug}/privacy-requests/{id}": {
			parameters: entity,
			post: write(
				"beginPrivacyReview",
				"Owner starts manual review. Does not verify identity.",
				200,
				privacyReview,
				true,
			),
		},
		"/health": {
			get: {
				...publicAccess,
				...operation(
					"health",
					"Process health.",
					200,
					z.strictObject({ status: z.literal("ok") }),
				),
			},
		},
		"/ready": {
			get: {
				...publicAccess,
				...operation(
					"ready",
					"Staff and auth database connectivity.",
					200,
					z.strictObject({ database: z.literal("connected") }),
				),
			},
		},
		"/auth/login": {
			get: { ...publicAccess, ...redirect },
			post: {
				...publicAccess,
				...redirect,
				operationId: "invitedLogin",
				requestBody: {
					required: true,
					content: {
						"application/x-www-form-urlencoded": {
							schema: schema(
								z.strictObject({
									code: z.string().regex(/^[-_a-zA-Z0-9]{43}$/),
								}),
							),
						},
					},
				},
			},
		},
		"/auth/callback": {
			get: {
				...publicAccess,
				...operation(
					"callback",
					"OIDC redirect only. Requires the matching single-use flow cookie. Replaces the staff session.",
					303,
				),
				parameters: [
					parameter("code", "query", z.string()),
					parameter("state", "query", z.string()),
					parameter("iss", "query", z.string(), false),
				],
			},
		},
		"/auth/session": {
			get: operation(
				"session",
				"Current workspace and CSRF token.",
				200,
				wire.session,
			),
		},
		"/auth/logout": {
			post: {
				...operation("logout", "Revoke the local session.", 204),
				parameters: [csrf],
			},
		},
		"/public/pilot-requests": {
			post: {
				...publicAccess,
				...operation(
					"pilot",
					"Record a fictional pilot request locally; no delivery.",
					201,
					z.strictObject({ reference: z.uuid() }),
				),
				parameters: [key],
				...body(pilotRequest),
			},
		},
		"/public/widget/sessions": {
			servers: widget,
			post: {
				...publicAccess,
				...body(wire.bootstrap),
				...operation(
					"startVisit",
					"Exchange the approved iframe's signed, single-use 60-second ticket for a branch-scoped visitor session.",
					200,
					wire.visitor,
				),
			},
		},
		"/public/widget/enquiries": {
			servers: widget,
			post: {
				...visit,
				...operation(
					"requestReview",
					"One adult staff-review request per session. No marketing permission.",
					204,
				),
				...body(webRequest),
			},
		},
		"/public/widget/withdraw": {
			servers: widget,
			post: {
				...visit,
				...operation(
					"withdraw",
					"Withdraw this session's web permission only.",
					204,
				),
			},
		},
		"/orgs/{slug}": {
			parameters: org,
			get: operation(
				"workspace",
				"Resolve an active membership.",
				200,
				wire.session,
			),
		},
		"/orgs/{slug}/setup": {
			parameters: org,
			get: operation(
				"readOwnerSetup",
				"Owner branch hours, counsellors and invitation states.",
				200,
				setupState,
			),
			post: {
				...operation(
					"changeOwnerSetup",
					"Owner only. If-Match is required except on create. Use the invitation version for revoke, membership version for remove, branch version otherwise.",
					200,
					result,
					true,
				),
				parameters: [csrf, key, { ...match, required: false }],
				...body(setupCommand),
			},
		},
		"/orgs/{slug}/reports/overview": {
			parameters: org,
			get: operation(
				"overview",
				"Owner snapshot across all branches.",
				200,
				wire.summary,
			),
		},
		"/orgs/{slug}/tasks": {
			parameters: org,
			get: {
				...operation(
					"tasks",
					"First open actions by due time. Counsellors only see their own branch assignments.",
					200,
					wire.pipelineResponse,
				),
				parameters: pagination,
			},
		},
		"/orgs/{slug}/leads": {
			parameters: org,
			get: {
				...operation(
					"leads",
					"Owner pipeline, newest first. Cursors bind actor and filters.",
					200,
					wire.pipelineResponse,
				),
				parameters: pagination,
			},
			post: write(
				"createLead",
				"Owner manual adult intake with a future IST next action.",
				201,
				creation,
				false,
			),
		},
		"/orgs/{slug}/leads/{id}": {
			parameters: entity,
			post: write(
				"changeLead",
				"Owners may update active leads. Assigned counsellors may only snooze or complete follow-ups.",
				200,
				changes,
				true,
			),
		},
		"/orgs/{slug}/catalogue/courses": {
			parameters: org,
			get: operation(
				"catalogue",
				"Owner catalogue with latest revisions and pinned batches.",
				200,
				wire.catalogueResponse,
			),
			post: write("createCourse", "Create an owner draft.", 201, draft, false),
		},
		"/orgs/{slug}/catalogue/courses/{id}/revisions": {
			parameters: entity,
			post: write(
				"reviseCourse",
				"Append a draft without changing branch or code.",
				201,
				draft,
				true,
			),
		},
		"/orgs/{slug}/catalogue/courses/{id}/publish": {
			parameters: entity,
			post: {
				...write(
					"publishCourse",
					"Approve the latest unexpired revision.",
					200,
					z.strictObject({}),
					true,
				),
				requestBody: {
					required: false,
					content: json(z.strictObject({}), "input"),
				},
			},
		},
		"/orgs/{slug}/catalogue/courses/{id}/batches": {
			parameters: entity,
			post: write(
				"scheduleBatch",
				"Schedule a future batch on the published revision. Returns the course ID and version.",
				201,
				batch,
				true,
			),
		},
		"/orgs/{slug}/simulations": {
			parameters: org,
			get: operation(
				"listSimulations",
				"Latest ten owner fixture runs.",
				200,
				wire.history,
			),
		},
		"/orgs/{slug}/simulations/{scenario}": {
			parameters: [slug, parameter("scenario", "path", wire.scenario)],
			post: {
				...operation(
					"simulate",
					"Queue a local fixture; never contacts a provider.",
					202,
					z.strictObject({ id: z.uuid() }),
				),
				parameters: [csrf, key],
			},
		},
	},
};
