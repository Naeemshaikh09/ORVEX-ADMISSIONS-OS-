import { randomBytes, randomUUID, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { ticketStore } from "../../packages/runtime/src/widget-ticket.js";
import { bootstrap } from "../../packages/runtime/src/responses.js";
import express, {
	type Request,
	type Response,
	type NextFunction,
} from "express";
import { rateLimit } from "express-rate-limit";
import type { Pool } from "pg";
import {
	publicCourses,
	processVisit,
	requestPrivacy,
	visitorMessages,
	submitMessage,
	type Visit,
} from "../../packages/db/src/widget.js";

export function widget(pool: Pool) {
	const app = express();
	const tickets = ticketStore();
	const template = readFileSync("apps/widget/index.html", "utf8");
	const sessions = new Map<string, Visit>();
	const hash = (s: string) => createHash("sha256").update(s).digest("hex");
	function reject(res: Response, status: number, title: string) {
		res
			.status(status)
			.type("application/problem+json")
			.json({
				status,
				title,
				type: "about:blank",
				requestId: res.get("X-Request-Id"),
			});
	}
	app.disable("x-powered-by");
	app.use((req, res, next) => {
		res.set({
			"X-Request-Id": randomUUID(),
			"Content-Security-Policy":
				"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'",
			"Cache-Control": "no-store",
			"Referrer-Policy": "no-referrer",
			"X-Content-Type-Options": "nosniff",
			"X-Robots-Tag": "noindex",
		});
		if (
			req.headers.host !== "127.0.0.1:3100" ||
			(req.method !== "GET" && req.get("Origin") !== "http://127.0.0.1:3100")
		)
			return reject(res, 403, "Origin not allowed");
		next();
	});
	for (const file of ["style.css", "form.js", "embed.js"]) {
		app.get(`/${file}`, (_, res) =>
			res.sendFile(file, { root: "apps/widget", cacheControl: false }),
		);
	}
	const base = "/api/v1/public/widget";
	const minuteLimit = () =>
		rateLimit({
			windowMs: 60000,
			limit: 30,
			handler: (_, res) => reject(res, 429, "Please wait before retrying."),
		});
	const reads = minuteLimit(),
		withdrawals = minuteLimit(),
		requests = minuteLimit();
	app.use((req, res, next) => {
		const path = req.path.toLowerCase();
		const limiter =
			path === `${base}/messages`
				? reads
				: path === `${base}/withdraw`
					? withdrawals
					: requests;
		return limiter(req, res, next);
	});
	app.use(express.json({ limit: "16kb" }));
	app.post(`${base}/messages`, async (req, res) => {
		const visit = sessions.get(hash(req.get("Authorization") ?? ""));
		if (!visit || visit.expires <= Date.now())
			return reject(res, 401, "Session expired.");
		res.json(await submitMessage(pool, visit, req.body, randomUUID()));
	});
	app.get(`${base}/messages`, async (req, res) => {
		const visit = sessions.get(hash(req.get("Authorization") ?? ""));
		if (!visit || visit.expires <= Date.now())
			return reject(res, 401, "Session expired.");
		res.json(await visitorMessages(pool, visit));
	});
	app.get("/embed/:site", (req, res) => {
		const frame = tickets.issue(req.params.site, req.get("Referer"));
		if (!frame || req.get("Sec-Fetch-Dest") !== "iframe")
			return reject(res, 403, "Unapproved widget frame");
		res.set(
			"Content-Security-Policy",
			`default-src 'self'; frame-ancestors ${frame.site.origin}; object-src 'none'; base-uri 'none'; form-action 'none'`,
		);
		res
			.type("html")
			.send(
				template
					.replaceAll("{{institute}}", frame.site.name)
					.replace("{{ticket}}", frame.ticket),
			);
	});
	app.post(
		`${base}/sessions`,
		rateLimit({
			windowMs: 3600000,
			limit: 10,
			handler: (_, res) => reject(res, 429, "Widget session limit reached."),
		}),
		async (req, res) => {
			const input = bootstrap.safeParse(req.body);
			const site = input.success ? tickets.consume(input.data.ticket) : null;
			if (!site)
				return reject(
					res,
					403,
					"Invalid or expired widget ticket. Reload the host page.",
				);
			for (const [key, s] of sessions)
				if (s.expires <= Date.now()) sessions.delete(key);
			const courses = await publicCourses(pool, site);
			const token = randomBytes(32).toString("base64url");
			const visit = {
				site,
				hash: hash(token),
				expires: Date.now() + 600000,
				key: randomUUID(),
				courses: new Map(courses.map((c) => [c.id, c.revision])),
			};
			sessions.set(visit.hash, visit);
			res.json({
				token,
				courses: courses.map(({ id, name, price, terms }) => ({
					id,
					name,
					price,
					terms,
				})),
			});
		},
	);
	app.post(
		[`${base}/enquiries`, `${base}/withdraw`, `${base}/privacy-requests`],
		async (req, res) => {
			const visit = sessions.get(hash(req.get("Authorization") ?? ""));
			if (!visit || visit.expires <= Date.now())
				return reject(res, 401, "Session expired. Reload this page.");
			if (req.path.endsWith("/privacy-requests")) {
				await requestPrivacy(pool, visit, req.body, randomUUID());
				res.status(204).end();
				return;
			}
			await processVisit(
				pool,
				visit,
				req.body,
				req.path.endsWith("/withdraw"),
				randomUUID(),
			);
			res.status(204).end();
		},
	);
	app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
		if (err instanceof Error) {
			if (err.message === "REPLY_BLOCKED")
				return reject(res, 403, "Web chat is no longer permitted.");
			if (err.message === "CONFLICT")
				return reject(res, 409, "Message key already used.");
			if (err.message === "USED")
				return reject(res, 409, "Already submitted. You can withdraw below.");
			if (err.message === "EXPIRED")
				return reject(res, 401, "Session expired. Reload this page.");
			if (err.message === "NOT_FOUND")
				return reject(res, 404, "Course changed. Reload and review.");
			if (
				err instanceof SyntaxError ||
				err.message === "INVALID" ||
				err.message === "INVALID_LEAD"
			)
				return reject(
					res,
					422,
					"Check eligibility, demo email and permission.",
				);
		}
		reject(res, 503, "Unable to confirm. Try again.");
	});
	return app;
}

export function secondSite() {
	const app = express();
	app.get("/", (req, res) => {
		if (req.headers.host !== "127.0.0.1:3200") {
			res.sendStatus(400);
			return;
		}
		res.set({
			"Content-Security-Policy":
				"default-src 'none'; script-src http://127.0.0.1:3100; frame-src http://127.0.0.1:3100; frame-ancestors 'none'",
			"Cache-Control": "no-store",
		});
		res
			.type("html")
			.send(
				'<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Vertex demo</title></head><body><h1>Vertex Career Studio · Local demo</h1><script src="http://127.0.0.1:3100/embed.js" data-site="vertex"></script></body></html>',
			);
	});
	return app;
}
