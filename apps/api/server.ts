import { createHash, randomUUID } from "node:crypto";
import express, {
	type Response,
	type Request,
	type NextFunction,
} from "express";
import { rateLimit } from "express-rate-limit";
import { parse } from "cookie";
import pg from "pg";
import * as oidc from "openid-client";
import next from "next";
import { withMembership } from "../../packages/db/src/membership.js";
import { book, calendar } from "../../packages/db/src/booking.js";
import { act, listThreads, inboxCursor } from "../../packages/db/src/inbox.js";
import { listPrivacy, startReview } from "../../packages/db/src/privacy.js";
import { recordPilot } from "../../packages/db/src/pilot.js";
import { readSetup, writeSetup } from "../../packages/db/src/setup.js";
import { widget, secondSite } from "./widget.js";
import {
	pipeline,
	writeLead,
	overview,
	DuplicateLead,
} from "../../packages/db/src/leads.js";
import { catalogue, changeCourse } from "../../packages/db/src/catalogue.js";
import {
	simulationCommand,
	listSimulations,
} from "../../packages/db/src/simulations.js";
import { localConfig } from "../../packages/runtime/src/index.js";

localConfig(process.env);
const origin = "http://127.0.0.1:3000";
const issuer = new URL("http://127.0.0.1:58080/realms/orvex");
const callback = `${origin}/api/v1/auth/callback`;
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
function pool(user: string, password?: string) {
	if (!password) throw Error("Missing local DB password");
	return new pg.Pool({
		host: "127.0.0.1",
		port: 55432,
		user,
		password,
		database: "orvex",
		connectionTimeoutMillis: 3000,
	});
}
const appDb = pool("local_app", process.env.ORVEX_APP_PASSWORD);
const authDb = pool("local_auth", process.env.ORVEX_AUTH_PASSWORD);
const config = await oidc.discovery(
	issuer,
	"orvex-local",
	{ token_endpoint_auth_method: "none" },
	oidc.None(),
	{ execute: [oidc.allowInsecureRequests] },
);
const pending = new Map<
	string,
	{
		state: string;
		nonce: string;
		verifier: string;
		expires: number;
		invite: string | null;
	}
>();
const cookie = { httpOnly: true, sameSite: "lax", path: "/api/v1" } as const;
function problem(res: Response, status: number, title: string) {
	res
		.status(status)
		.type("application/problem+json")
		.json({
			type: "about:blank",
			status,
			title,
			requestId: res.get("X-Request-Id"),
		});
}
const app = express();
app.disable("x-powered-by");
app.disable("etag");
app.use((req, res, nextHandler) => {
	if (req.headers.host !== "127.0.0.1:3000")
		return problem(res, 400, "Invalid host");
	res.set({
		"Cache-Control": "private, no-store",
		"Referrer-Policy": req.path === "/sign-in" ? "same-origin" : "no-referrer",
		"X-Request-Id": randomUUID(),
		"X-Frame-Options": "DENY",
		"X-Content-Type-Options": "nosniff",
	});
	nextHandler();
});
const api = express.Router();
app.use("/api/v1", api);
// CRM bursts must not consume the quota for revoking a session.
function minuteLimit(limit: number) {
	return rateLimit({
		limit,
		windowMs: 60000,
		handler: (_, res) => problem(res, 429, "Too many requests"),
	});
}
const sessionLimit = minuteLimit(60);
const logoutLimit = minuteLimit(30);
const businessLimit = minuteLimit(120);
api.use((req, res, next) => {
	const path = req.path.toLowerCase();
	const limiter =
		path === "/auth/logout"
			? logoutLimit
			: path.startsWith("/auth/")
				? sessionLimit
				: businessLimit;
	return limiter(req, res, next);
});
api.get("/health", (_, res) => {
	res.json({ status: "ok" });
});
api.get("/ready", async (_, res) => {
	await Promise.all([appDb.query("select 1"), authDb.query("select 1")]);
	res.json({ database: "connected" });
});
api.all(
	"/auth/login",
	express.urlencoded({ extended: false, limit: "1kb" }),
	rateLimit({
		limit: 10,
		windowMs: 900000,
		handler: (_, res) => problem(res, 429, "Too many login attempts"),
	}),
	async (req, res) => {
		if (!["GET", "POST"].includes(req.method))
			return problem(res, 405, "Method not allowed");
		if (
			req.method === "POST" &&
			(req.get("Origin") !== origin ||
				typeof req.body?.code !== "string" ||
				!/^[-_a-zA-Z0-9]{43}$/.test(req.body.code))
		)
			return problem(res, 400, "Invalid local invitation");
		if (req.get("Sec-Fetch-Site") === "cross-site")
			return problem(res, 403, "Start from the sign-in page");
		for (const [key, flow] of pending)
			if (flow.expires <= Date.now()) pending.delete(key);
		const id = oidc.randomState(),
			state = oidc.randomState(),
			nonce = oidc.randomNonce(),
			verifier = oidc.randomPKCECodeVerifier();
		pending.set(id, {
			state,
			nonce,
			verifier,
			expires: Date.now() + 300000,
			invite: req.method === "POST" ? hash(req.body.code) : null,
		});
		res.cookie("orvex_flow", id, { ...cookie, maxAge: 300000 });
		res.redirect(
			oidc.buildAuthorizationUrl(config, {
				redirect_uri: callback,
				scope: "openid email",
				state,
				nonce,
				prompt: "login",
				code_challenge_method: "S256",
				code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
			}).href,
		);
	},
);
api.get("/auth/callback", async (req, res) => {
	const cookies = parse(req.headers.cookie ?? "");
	const id = cookies.orvex_flow ?? "";
	const flow = pending.get(id);
	pending.delete(id);
	res.clearCookie("orvex_flow", cookie);
	if (!flow || flow.expires <= Date.now())
		return problem(res, 400, "Restart sign-in");
	const tokens = await oidc
		.authorizationCodeGrant(config, new URL(req.originalUrl, origin), {
			pkceCodeVerifier: flow.verifier,
			expectedState: flow.state,
			expectedNonce: flow.nonce,
			idTokenExpected: true,
		})
		.catch(() => null);
	const claims = tokens?.claims();
	if (!claims || claims.email_verified !== true)
		return problem(res, 401, "Verified sign-in required");
	if (flow.invite) {
		const accepted = await authDb.query<{ id: string | null }>(
			"SELECT admissions.accept_invite($1,$2,$3,$4,$5) AS id",
			[
				flow.invite,
				claims.iss,
				claims.sub,
				claims.email,
				res.get("X-Request-Id"),
			],
		);
		if (!accepted.rows[0]?.id)
			return problem(
				res,
				403,
				"Invitation not valid for this account or no longer available",
			);
	}
	const actor = await withMembership(
		appDb,
		{ issuer: claims.iss, subject: claims.sub },
		"northstar",
		async (_, m) => m.actor_id,
	);
	const token = oidc.randomState();
	if (cookies.orvex_session) await revoke(cookies.orvex_session);
	await authDb.query(
		"INSERT INTO admissions.sessions(session_hash,user_id,csrf_hash,expires_at) VALUES ($1,$2,$3,now()+interval '30 minutes')",
		[hash(token), actor, hash(hash(`csrf:${token}`))],
	);
	res.cookie("orvex_session", token, { ...cookie, maxAge: 1800000 });
	res.redirect(303, "/app/northstar/overview");
});
async function revoke(token: string) {
	await authDb.query(
		"UPDATE admissions.sessions SET revoked_at=now() WHERE session_hash=$1",
		[hash(token)],
	);
}
api.post(
	"/public/pilot-requests",
	minuteLimit(5),
	express.json({ limit: "4kb" }),
	async (req, res) => {
		if (req.get("Origin") !== origin || !req.is("application/json"))
			return problem(res, 403, "Use the local pilot request form");
		res
			.status(201)
			.json(
				await recordPilot(appDb, req.get("Idempotency-Key") ?? "", req.body),
			);
	},
);
api.use("/orgs/:slug/catalogue", express.json({ limit: "32kb" }));
api.use("/orgs/:slug/setup", express.json({ limit: "4kb" }));
api.use("/orgs/:slug/leads", express.json({ limit: "8kb" }));
api.use(
	["/orgs/:slug/demo-sessions", "/orgs/:slug/bookings"],
	express.json({ limit: "4kb" }),
);
api.use("/orgs/:slug/conversations", express.json({ limit: "16kb" }));
api.use("/orgs/:slug/privacy-requests", express.json({ limit: "1kb" }));
api.use(async (req, res, nextHandler) => {
	const token = parse(req.headers.cookie ?? "").orvex_session;
	if (!token) return problem(res, 401, "Sign in required");
	const { rows } = await authDb.query<{
		issuer: string;
		subject: string;
		csrf_hash: string;
	}>("SELECT * FROM admissions.session_identity($1)", [hash(token)]);
	const identity = rows[0];
	if (!identity) return problem(res, 401, "Sign in required");
	if (req.method === "POST") {
		const csrf = req.get("X-CSRF-Token");
		if (
			req.get("Origin") !== origin ||
			!csrf ||
			hash(csrf) !== identity.csrf_hash
		)
			return problem(res, 403, "Invalid request");
	}
	const booking =
		/^\/orgs\/([a-z0-9-]+)\/(demo-sessions|bookings\/holds|bookings\/([a-f0-9-]+)\/confirm)$/.exec(
			req.path,
		);
	if (booking?.[1]) {
		const op =
			booking[2] === "demo-sessions"
				? "schedule"
				: booking[3]
					? "confirm"
					: "hold";
		if (req.method === "GET" && op === "schedule") {
			res.json(await withMembership(appDb, identity, booking[1], calendar));
			return;
		}
		if (req.method === "POST") {
			const result = await withMembership(
				appDb,
				identity,
				booking[1],
				(db, m) =>
					book(
						db,
						m,
						op,
						req.body,
						req.get("Idempotency-Key") ?? "",
						req.get("If-Match"),
						res.get("X-Request-Id") ?? randomUUID(),
						booking[3],
					),
				"command",
			);
			res
				.set("ETag", `"${result.version}"`)
				.status(op === "confirm" ? 200 : 201)
				.json(result);
			return;
		}
	}
	const stream = /^\/orgs\/([a-z0-9-]+)\/events$/.exec(req.path);
	if (stream?.[1] && req.method === "GET") {
		const verifiedIdentity = identity;
		const slug = stream[1];
		let cursor = req.get("Last-Event-ID");
		let timer: ReturnType<typeof setTimeout>;
		const deadline = Date.now() + 90000;
		res.on("close", () => clearTimeout(timer));
		async function tick() {
			if (res.destroyed || res.writableEnded) return;
			try {
				if (Date.now() >= deadline) return res.end();
				const live = await authDb.query(
					"SELECT 1 FROM admissions.session_identity($1)",
					[hash(token ?? "")],
				);
				if (!live.rowCount) return res.end();
				const next = await withMembership(
					appDb,
					verifiedIdentity,
					slug,
					inboxCursor,
				);
				if (res.destroyed) return;
				if (!res.headersSent) {
					res.set({
						"Content-Type": "text/event-stream",
						"Cache-Control": "private, no-store",
						"X-Accel-Buffering": "no",
					});
					res.write(`retry: ${3000 + Math.floor(Math.random() * 2000)}\n\n`);
				}
				const sent = res.write(
					next === cursor
						? ": keepalive\n\n"
						: `id: ${next}\nevent: inbox\ndata: {}\n\n`,
				);
				if (!sent) return res.end();
				cursor = next;
				timer = setTimeout(tick, 2000);
			} catch (err) {
				if (res.headersSent || res.destroyed) res.end();
				else nextHandler(err);
			}
		}
		await tick();
		return;
	}
	const conversations =
		/^\/orgs\/([a-z0-9-]+)\/conversations(?:\/([a-f0-9-]+))?$/.exec(req.path);
	if (conversations?.[1]) {
		const id = conversations[2];
		if (req.method === "GET" && !id) {
			res.json(
				await withMembership(appDb, identity, conversations[1], listThreads),
			);
			return;
		}
		if (req.method === "POST" && id) {
			const result = await withMembership(
				appDb,
				identity,
				conversations[1],
				(db, m) =>
					act(
						db,
						m,
						id,
						req.body,
						req.get("If-Match"),
						req.get("Idempotency-Key") ?? "",
						res.get("X-Request-Id") ?? randomUUID(),
					),
				"command",
			);
			res.set("ETag", `"${result.version}"`).json(result);
			return;
		}
	}
	const privacy =
		/^\/orgs\/([a-z0-9-]+)\/privacy-requests(?:\/([a-f0-9-]+))?$/.exec(
			req.path,
		);
	if (privacy?.[1]) {
		if (req.method === "GET" && !privacy[2]) {
			res.json(await withMembership(appDb, identity, privacy[1], listPrivacy));
			return;
		}
		const id = privacy[2];
		if (req.method === "POST" && id) {
			const result = await withMembership(
				appDb,
				identity,
				privacy[1],
				(db, m) =>
					startReview(
						db,
						m,
						id,
						req.body,
						req.get("Idempotency-Key") ?? "",
						req.get("If-Match"),
						res.get("X-Request-Id") ?? randomUUID(),
					),
				"command",
			);
			res.set("ETag", `"${result.version}"`).json(result);
			return;
		}
	}
	const setup = /^\/orgs\/([a-z0-9-]+)\/setup$/.exec(req.path);
	if (setup?.[1]) {
		if (req.method === "GET") {
			res.json(await withMembership(appDb, identity, setup[1], readSetup));
			return;
		}
		if (req.method === "POST") {
			const data = await withMembership(
				appDb,
				identity,
				setup[1],
				(db, m) =>
					writeSetup(
						db,
						m,
						req.body,
						req.get("Idempotency-Key") ?? "",
						req.get("If-Match"),
						res.get("X-Request-Id") ?? randomUUID(),
					),
				"command",
			);
			res.set("ETag", `"${data.version}"`).json(data);
			return;
		}
	}
	const report = /^\/orgs\/([a-z0-9-]+)\/reports\/overview$/.exec(req.path);
	if (report?.[1] && req.method === "GET") {
		res.json(await withMembership(appDb, identity, report[1], overview));
		return;
	}
	const tasks = /^\/orgs\/([a-z0-9-]+)\/tasks$/.exec(req.path);
	if (tasks?.[1] && req.method === "GET") {
		res.json(
			await withMembership(appDb, identity, tasks[1], (db, m) =>
				pipeline(db, m, true, req.query),
			),
		);
		return;
	}
	const leads = /^\/orgs\/([a-z0-9-]+)\/leads(?:\/([a-f0-9-]+))?$/.exec(
		req.path,
	);
	if (leads?.[1]) {
		if (req.method === "GET" && !leads[2]) {
			res.json(
				await withMembership(appDb, identity, leads[1], (db, m) =>
					pipeline(db, m, false, req.query),
				),
			);
			return;
		}
		if (req.method === "POST") {
			const saved = await withMembership(
				appDb,
				identity,
				leads[1],
				(db, m) =>
					writeLead(
						db,
						m,
						req.body,
						req.get("Idempotency-Key") ?? "",
						res.get("X-Request-Id") ?? randomUUID(),
						leads[2],
						req.get("If-Match"),
					),
				"command",
			);
			res
				.set("ETag", `"${saved.version}"`)
				.status(leads[2] ? 200 : 201)
				.json(saved);
			return;
		}
	}
	const courses =
		/^\/orgs\/([a-z0-9-]+)\/catalogue\/courses(?:\/([a-f0-9-]+)\/(publish|revisions|batches))?$/.exec(
			req.path,
		);
	if (courses?.[1]) {
		if (req.method === "GET" && !courses[2]) {
			res.json(await withMembership(appDb, identity, courses[1], catalogue));
			return;
		}
		if (req.method === "POST") {
			const result = await withMembership(
				appDb,
				identity,
				courses[1],
				(client, m) =>
					changeCourse(
						client,
						m,
						req.get("Idempotency-Key") ?? "",
						res.get("X-Request-Id") ?? randomUUID(),
						req.body,
						courses[2],
						req.get("If-Match"),
						courses[3],
					),
				"command",
			);
			res
				.set("ETag", `"${result.version}"`)
				.status(courses[3] === "publish" ? 200 : 201)
				.json(result);
			return;
		}
	}
	const route = /^\/orgs\/([a-z0-9-]+)\/simulations(?:\/([a-z]+))?$/.exec(
		req.path,
	);
	if (route?.[1]) {
		const scenario = route[2];
		if (req.method === "POST" && scenario) {
			const result = await withMembership(
				appDb,
				identity,
				route[1],
				(client, m) =>
					simulationCommand(
						client,
						m,
						scenario,
						req.get("Idempotency-Key") ?? "",
						res.get("X-Request-Id") ?? randomUUID(),
					),
				"command",
			);
			res.status(202).json(result);
			return;
		}
		if (req.method === "GET" && !scenario) {
			res.json(
				await withMembership(appDb, identity, route[1], (client, m) =>
					listSimulations(client, m.member_role),
				),
			);
			return;
		}
	}
	if (req.method === "POST" && req.path === "/auth/logout") {
		await revoke(token);
		res.clearCookie("orvex_session", cookie).status(204).end();
		return;
	}
	const slug =
		req.path === "/auth/session"
			? "northstar"
			: /^\/orgs\/([a-z0-9-]+)$/.exec(req.path)?.[1];
	if (!slug || req.method !== "GET") return nextHandler();
	const data = await withMembership(
		appDb,
		identity,
		slug,
		async (client, m) => {
			const result = await client.query<{ display_name: string }>(
				"SELECT display_name FROM admissions.organizations WHERE org_id=$1",
				[m.org_id],
			);
			return { name: result.rows[0]?.display_name, role: m.member_role };
		},
	);
	res.json({ ...data, csrf: hash(`csrf:${token}`) });
});
api.use((_, res) => problem(res, 404, "Not found"));
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
	if (err instanceof Error) {
		if (err.message === "INVALID_BOOKING")
			return problem(
				res,
				422,
				"Check future session dates, capacity, version and learner confirmation.",
			);
		if (err.message === "CAPACITY")
			return problem(res, 409, "No seat available or session already started.");
		if (err.message === "BOOKING_STALE")
			return problem(
				res,
				409,
				"Slot, lead or hold changed or expired. Refresh the calendar.",
			);
		if (err.message === "ACTIVE_BOOKING")
			return problem(res, 409, "An active booking or overlapping hold exists.");
		if ("code" in err && err.code === "23P01")
			return problem(res, 409, "Room already scheduled during this time.");
		if (err.message === "BAD_THREAD")
			return problem(res, 422, "Check message, version and command key.");
		if (err.message === "STALE_THREAD")
			return problem(
				res,
				409,
				"Conversation changed. Refresh before continuing.",
			);
		if (err.message === "REPLY_BLOCKED")
			return problem(
				res,
				403,
				"Reply blocked. Check session, permission and lead status.",
			);
		if (err.message === "BAD_PRIVACY")
			return problem(res, 422, "Invalid privacy command.");
		if (err.message === "STALE_PRIVACY")
			return problem(res, 409, "Review already changed. Reload the queue.");
		if (err.message === "PILOT_INPUT")
			return problem(
				res,
				422,
				"Use fictional details, an @example.invalid address and confirm permission.",
			);
		if (err.message === "BRANCH_IN_USE")
			return problem(
				res,
				409,
				"Keep one active branch. Remove active staff, pending invites, courses and open leads before archival.",
			);
		if (err.message === "BAD_SETUP")
			return problem(
				res,
				422,
				"Check the name, city and daily opening and closing times.",
			);
		if (err.message === "SETUP_CONFLICT")
			return problem(
				res,
				409,
				"Duplicate branch, existing invitation or stale version. Reload setup.",
			);
		if (err instanceof DuplicateLead) {
			res
				.status(409)
				.type("application/problem+json")
				.json({
					type: "about:blank",
					status: 409,
					title: "Active enquiry already exists.",
					code: "DUPLICATE_LEAD",
					existing: err.existing,
					requestId: res.get("X-Request-Id"),
				});
			return;
		}
		if (err.message === "INVALID_PAGE")
			return problem(res, 422, "Invalid filter or cursor");
		if (err.message === "CONTACT_KEY")
			return problem(res, 503, "Contact storage key is not configured.");
		if (err.message === "INVALID_LEAD")
			return problem(
				res,
				422,
				"Check adult confirmation, contact, stage and task details.",
			);
		if (err.message === "BAD_DUE")
			return problem(res, 422, "Choose a future follow-up time in IST.");
		if (err.message === "DUPLICATE_LEAD")
			return problem(
				res,
				409,
				"This contact already has an active enquiry for this course.",
			);
		if (err.message === "STALE_LEAD")
			return problem(
				res,
				409,
				"Lead changed or closed. Reload before editing.",
			);
		if (err.message === "BAD_BATCH")
			return problem(
				res,
				422,
				"Use a future start within course validity, a later end and positive whole seats.",
			);
		if (err.message === "BATCH_EXISTS")
			return problem(res, 409, "A batch already starts at this time.");
		if (err.message === "INVALID_COURSE" || err instanceof SyntaxError)
			return problem(res, 422, "Check course fields, version and request key");
		if (err.message === "STALE_COURSE")
			return problem(
				res,
				409,
				"Course changed or expired. Refresh before publishing.",
			);
		if (err.message === "DUPLICATE_COURSE")
			return problem(res, 409, "Course code already exists at this branch");
		if ("status" in err && err.status === 413)
			return problem(res, 413, "Request too large");
		if (err.message === "FORBIDDEN")
			return problem(res, 403, "Insufficient permissions");
		if (err.message === "INVALID")
			return problem(res, 422, "Invalid scenario or command key");
		if (err.message === "CONFLICT")
			return problem(res, 409, "Command key already used");
	}
	if (err instanceof Error && err.message === "NOT_FOUND")
		return problem(res, 404, "Not found");
	problem(res, 503, "Service unavailable");
});
const web = next({
	dev: true,
	dir: "apps/web",
	hostname: "127.0.0.1",
	port: 3000,
});
await web.prepare();
const render = web.getRequestHandler();
app.use((req, res) => render(req, res));
secondSite().listen(3200, "127.0.0.1", () => {
	widget(appDb).listen(3100, "127.0.0.1", () => {
		app.listen(3000, "127.0.0.1", () => console.log("Local ORVEX ready"));
	});
});
