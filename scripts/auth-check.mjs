import { chromium } from "playwright";
import * as contracts from "../packages/runtime/src/responses.ts";
import { setupState } from "../packages/runtime/src/setup.ts";
function checked(schema, data) {
	const parsed = schema.safeParse(data);
	if (!parsed.success)
		throw Error(
			"Response schema mismatch: " +
				parsed.error.issues
					.map((i) => i.path.join(".") + ":" + i.code)
					.join(", "),
		);
	return parsed.data;
}
import pg from "pg";
import axe from "axe-core";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
const baseURL = "http://127.0.0.1:3000";
const server = spawn(
	process.execPath,
	["--import", "tsx", "apps/api/server.ts"],
	{
		env: {
			...process.env,
			NODE_ENV: "development",
			NEXT_TELEMETRY_DISABLED: "1",
		},
		stdio: ["ignore", "pipe", "inherit"],
	},
);
let browser;
let worker;
try {
	let ready = false;
	server.stdout.on("data", (chunk) => {
		if (chunk.toString().includes("Local ORVEX ready")) ready = true;
	});
	for (let i = 0; i < 120 && !ready && server.exitCode === null; i++)
		await delay(1000);
	assert.ok(ready, "Local server unavailable");
	browser = await chromium.launch(
		process.platform === "win32" ? { channel: "msedge" } : {},
	);
	const context = await browser.newContext({ baseURL });
	const page = await context.newPage();
	page.setDefaultTimeout(90000);
	const api = context.request;
	const session = "/api/v1/auth/session",
		logout = "/api/v1/auth/logout";
	assert.equal((await api.get(session)).status(), 401);
	assert.equal((await api.get("/api/v1/auth/callback")).status(), 400);
	assert.equal((await api.get("/api/v1/ready")).status(), 200);
	await page.goto("/sign-in");
	const violations = [];
	async function keyTo(key, selector) {
		await page.keyboard.press(key);
		assert.ok(
			await page
				.locator(selector)
				.evaluate(
					(el) => el === document.activeElement && el.matches(":focus-visible"),
				),
			"Focus expected on " + selector,
		);
	}
	async function capture(name) {
		if (!(await page.evaluate(() => Boolean(window.axe))))
			await page.addScriptTag({ content: axe.source });
		for (const [width, height] of [
			[360, 800],
			[768, 1024],
			[1440, 900],
		]) {
			await page.setViewportSize({ width, height });
			await page.evaluate(() => document.fonts.ready.then(() => true));
			const issues = await page.evaluate(async () => {
				const result = await window.axe.run(document, {
					runOnly: {
						type: "tag",
						values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
					},
				});
				return result.violations.map((v) => ({
					rule: v.id,
					targets: v.nodes.map((n) => n.target),
				}));
			});
			console.log(name, width, "axe violations:", JSON.stringify(issues));
			violations.push(...issues);
			assert.ok(
				await page.evaluate(
					() => document.documentElement.scrollWidth <= innerWidth,
				),
			);
			await page.screenshot({
				path: "test-results/" + name + "-" + width + ".png",
				fullPage: true,
			});
		}
		await page.setViewportSize({ width: 320, height: 600 });
		assert.ok(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= innerWidth,
			),
			name + " narrow reflow",
		);
		await page.setViewportSize({ width: 1440, height: 900 });
	}
	await page.goto("/");
	await capture("home");
	for (const route of [
		"product",
		"solutions/training-institutes",
		"security",
		"pricing",
		"demo",
		"privacy",
		"terms",
		"contact",
	]) {
		await page.locator(`a[href="/${route}"]`).first().click();
		await page.waitForURL(baseURL + "/" + route);
		await page.getByRole("heading", { level: 1 }).waitFor({ timeout: 15000 });
		await capture(route.split("/").pop());
	}
	const pilot = "/api/v1/public/pilot-requests";
	const sample = {
		organization: "Demo Skills",
		name: "Demo Owner",
		email: "test@example.invalid",
		city: "Nashik",
		process: "CRM",
		notice: "pilot-demo-v1",
		consent: true,
	};
	const pilotHeaders = {
		origin: baseURL,
		"Idempotency-Key": crypto.randomUUID(),
	};
	assert.equal(
		(
			await api.post(pilot, {
				headers: pilotHeaders,
				data: { ...sample, consent: false },
			})
		).status(),
		422,
	);
	const request = await api.post(pilot, {
		headers: pilotHeaders,
		data: sample,
	});
	assert.equal(request.status(), 201);
	assert.deepEqual(
		await (
			await api.post(pilot, { headers: pilotHeaders, data: sample })
		).json(),
		await request.json(),
	);
	for (const key of ["organization", "name", "email", "city"])
		await page.fill(`input[name="${key}"]`, sample[key]);
	await page.getByRole("checkbox").check();
	await page.getByRole("button", { name: "Save demo request" }).click();
	await page.getByText(/Saved locally. Reference:/).waitFor({ timeout: 8000 });
	await page.getByRole("link", { name: "Staff sign-in" }).click();
	await page.getByRole("link", { name: /Continue/ }).waitFor();
	await capture("signin");
	await keyTo("Tab", ".skip");
	await keyTo("Enter", "#content");
	await keyTo("Tab", 'a[href="/api/v1/auth/login"]');
	await page.keyboard.press("Enter");
	await page.locator("#username").waitFor();
	assert.equal(new URL(page.url()).origin, "http://127.0.0.1:58080");
	await page.fill("#username", "owner");
	await page.fill("#password", process.env.ORVEX_DEMO_PASSWORD);
	await page.keyboard.press("Enter");
	await page.waitForURL(baseURL + "/app/northstar/overview", {
		timeout: 30000,
	});
	await page.getByRole("heading", { name: "Northstar Skills Lab" }).waitFor();
	await page.getByText(/No simulations yet/).waitFor();
	await capture("overview");
	await keyTo("Tab", ".skip");
	await keyTo("Enter", "#content");
	await keyTo("Tab", 'a[href="#summary"]');
	await keyTo("Tab", 'a[href="#simulator"]');
	await keyTo("Enter", "#simulator");
	await keyTo("Tab", "#scenario");
	await keyTo("Tab", "#simulator button");
	await keyTo("Tab", "#history button");
	const cookies = await context.cookies();
	const sid = cookies.find((c) => c.name === "orvex_session");
	assert.ok(sid?.httpOnly);
	assert.equal((await api.get("/api/v1/orgs/vertex")).status(), 404);
	assert.equal(
		(await api.post(logout, { headers: { origin: baseURL } })).status(),
		403,
	);
	const data = checked(
		contracts.session,
		await (await api.get(session)).json(),
	);
	const endpoint = "/api/v1/orgs/northstar/simulations";
	const headers = {
		origin: baseURL,
		"X-CSRF-Token": data.csrf,
		"Idempotency-Key": crypto.randomUUID(),
	};
	assert.equal(
		(await api.get("/api/v1/orgs/vertex/simulations")).status(),
		404,
	);
	assert.equal((await api.post(endpoint + "/delivery")).status(), 403);
	assert.equal(
		(await api.post(endpoint + "/unsupported", { headers })).status(),
		422,
	);
	const create = async (scenario) =>
		api.post(endpoint + "/" + scenario, { headers });
	const first = await create("duplicate");
	assert.equal(first.status(), 202);
	assert.deepEqual(
		await (await create("duplicate")).json(),
		await first.json(),
	);
	assert.equal((await create("timeout")).status(), 409);
	await page.keyboard.press("Enter");
	await page.locator("li").getByText("QUEUED").waitFor();
	worker = spawn(process.execPath, ["--import", "tsx", "apps/worker/main.ts"], {
		env: { ...process.env, NODE_ENV: "test" },
		stdio: "inherit",
	});
	await page.locator("li").getByText("DELIVERED").waitFor({ timeout: 20000 });
	assert.equal(await page.locator("li").count(), 1);
	for (const [scenario, status] of [
		["timeout", "UNKNOWN"],
		["disabled", "BLOCKED"],
	]) {
		await page.locator("#scenario").focus();
		await page.keyboard.press("End");
		if (scenario === "timeout") await page.keyboard.press("ArrowUp");
		assert.equal(await page.inputValue("#scenario"), scenario);
		await keyTo("Tab", "#simulator button");
		await page.keyboard.press("Enter");
		await page.locator("li").getByText(status).waitFor({ timeout: 20000 });
		assert.ok(
			await page
				.locator("#simulator button")
				.evaluate((el) => el === document.activeElement),
		);
	}
	assert.equal(await page.locator("li").count(), 3);
	await capture("simulator");
	checked(
		contracts.history,
		await (await api.get("/api/v1/orgs/northstar/simulations")).json(),
	);
	assert.equal(
		(
			await api.post(logout, {
				headers: {
					origin: "https://example.invalid",
					"X-CSRF-Token": data.csrf,
				},
			})
		).status(),
		403,
	);
	await keyTo("Tab", "#history button");
	await keyTo("Tab", "section.workspace > button.quiet");
	await page.getByRole("link", { name: "Course catalogue" }).click();
	await page.getByText(/No courses yet/).waitFor({ timeout: 30000 });
	const courses = "/api/v1/orgs/northstar/catalogue/courses";
	assert.equal(
		(await api.get(courses.replace("northstar", "vertex"))).status(),
		404,
	);
	for (const [field, value] of Object.entries({
		code: "WEB-01",
		title: "Demo web foundations",
		description: "Fictional course for local testing",
		language: "English",
		prerequisites: "None",
		feeTerms: "Includes taxes",
		refundPolicy: "Contact staff for review",
		durationHours: "48",
		fee: "10250.05",
		validThrough: "2099-05-15",
	})) {
		await page.fill(`input[name="${field}"]`, value);
	}
	await page.getByRole("button", { name: "Save draft" }).click();
	await page.getByText(/Draft saved/).waitFor({ timeout: 10000 });
	await page
		.getByText("₹10,250.05", { exact: true })
		.waitFor({ timeout: 5000 });
	await capture("course-draft");
	const draft = (await (await api.get(courses)).json()).courses[0];
	assert.equal(draft.pricePaise, "1025005");
	assert.equal(draft.status, "Draft");
	const publish = courses + "/" + draft.id + "/publish";
	const publishHeaders = {
		...headers,
		"If-Match": '"1"',
		"Idempotency-Key": crypto.randomUUID(),
	};
	assert.equal(
		(
			await api.post(publish, {
				headers: { ...publishHeaders, "If-Match": '"2"' },
			})
		).status(),
		409,
	);
	await page.getByRole("button", { name: "Approve and publish" }).click();
	await page.getByText(/Published in the local/).waitFor({ timeout: 10000 });
	await page.reload();
	await page.getByText(/Published · Revision 1/).waitFor({ timeout: 10000 });
	assert.equal(
		(await api.post(publish, { headers: publishHeaders })).status(),
		409,
	);
	await capture("course-published");
	const batches = courses + "/" + draft.id + "/batches";
	const batchHeaders = {
		...headers,
		"If-Match": '"2"',
		"Idempotency-Key": crypto.randomUUID(),
	};
	const schedule = {
		start: "2099-02-01T10:00",
		end: "2099-02-01T12:00",
		capacity: 18,
	};
	for (const invalid of [
		{ capacity: 0 },
		{ end: schedule.start },
		{ start: "2099-06-02T10:00", end: "2099-06-02T11:00" },
	]) {
		assert.equal(
			(
				await api.post(batches, {
					headers: batchHeaders,
					data: { ...schedule, ...invalid },
				})
			).status(),
			422,
		);
	}
	await page.locator("summary").click();
	for (const [name, value] of Object.entries(schedule))
		await page.fill('input[name="' + name + '"]', String(value));
	await page.getByRole("button", { name: "Save batch" }).click();
	await page.getByText(/18 seats/).waitFor({ timeout: 10000 });
	assert.equal(
		(
			await api.post(batches, { headers: batchHeaders, data: schedule })
		).status(),
		409,
	);
	await page.getByRole("button", { name: "Edit as new revision" }).click();
	await page.getByRole("heading", { name: "Revise WEB-01" }).waitFor();
	await page.fill('input[name="fee"]', "11000.50");
	await page.getByLabel("Lab access").check();
	await page.getByRole("button", { name: "Save revision" }).click();
	await page
		.getByText(/Still published: revision 1/)
		.waitFor({ timeout: 10000 });
	await capture("revision");
	await page.getByRole("button", { name: "Approve and publish" }).click();
	await page.getByText(/Published · Revision 2/).waitFor({ timeout: 10000 });
	await page.reload();
	await page
		.getByText(/Approved features: Lab access/)
		.waitFor({ timeout: 10000 });
	const latest = checked(
		contracts.catalogueResponse,
		await (await api.get(courses)).json(),
	).courses[0];
	assert.equal(latest.currentRevision, 2);
	assert.equal(latest.currentFee, "1100050");
	assert.equal(latest.batches.length, 1);
	assert.equal(latest.batches[0].revision, 1);
	assert.equal(
		new Date(latest.batches[0].start).toISOString(),
		"2099-02-01T04:30:00.000Z",
	);
	await capture("batches");
	await page.getByRole("link", { name: "Leads" }).click();
	await page.getByText("No enquiries yet.").waitFor({ timeout: 30000 });
	const crm = "/api/v1/orgs/northstar/leads";
	const getPipeline = async () =>
		checked(contracts.pipelineResponse, await (await api.get(crm)).json());
	const initial = await getPipeline();
	const enquiry = {
		action: "create",
		adult: true,
		course: initial.courses[0].id,
		owner: initial.staff[0].id,
		contact: "learner@example.invalid",
		kind: "Review enquiry",
		due: "2098-01-01T10:00",
	};
	const sendLead = (
		body,
		key = crypto.randomUUID(),
		suffix = "",
		version = 1,
	) =>
		api.post(crm + suffix, {
			headers: {
				...headers,
				"Idempotency-Key": key,
				...(suffix ? { "If-Match": '"' + version + '"' } : {}),
			},
			data: body,
		});
	assert.equal(
		(await api.get(crm.replace("northstar", "vertex"))).status(),
		404,
	);
	assert.equal((await sendLead({ ...enquiry, adult: false })).status(), 422);
	assert.equal(
		(await sendLead({ ...enquiry, due: "2020-01-01T10:00" })).status(),
		422,
	);
	await page.getByLabel("Confirmed age").check();
	await page.fill('input[name="contact"]', enquiry.contact);
	await page.locator('input[name="due"]').first().fill(enquiry.due);
	await page.getByRole("button", { name: "Save enquiry" }).click();
	await page.getByText("Activity timeline (1)").waitFor({ timeout: 12000 });
	assert.equal(
		(
			await sendLead({ ...enquiry, contact: " LEARNER@example.invalid " })
		).status(),
		409,
	);
	const saved = await getPipeline();
	assert.equal(saved.leads.length, 1);
	assert.ok(!JSON.stringify(saved).includes(enquiry.contact));
	const leadPath = "/" + saved.leads[0].id;
	await page.getByText("Reassign counsellor", { exact: true }).click();
	await page.getByRole("button", { name: "Reassign", exact: true }).click();
	await page.getByText("Activity timeline (2)").waitFor({ timeout: 10000 });
	assert.equal(
		(
			await sendLead(
				{ action: "transition", to: "QUALIFIED" },
				crypto.randomUUID(),
				leadPath,
				1,
			)
		).status(),
		409,
	);
	await page.getByText("Update stage", { exact: true }).click();
	await page.selectOption('select[name="to"]', "QUALIFIED");
	await page.getByRole("button", { name: "Record outcome" }).click();
	await page.getByText("Activity timeline (3)").waitFor({ timeout: 10000 });
	await page.getByText("Complete follow-up", { exact: true }).click();
	await page.locator('input[name="due"]').last().fill("2098-01-02T15:00");
	await page
		.locator('select[name="kind"]')
		.last()
		.selectOption("Review demo options");
	await page
		.getByRole("button", { name: "Complete and schedule next" })
		.click();
	await page.getByText("Activity timeline (4)").waitFor({ timeout: 10000 });
	await page.reload();
	await page.getByText("Activity timeline (4)").click();
	const current = (await getPipeline()).leads[0];
	assert.equal(current.stage, "QUALIFIED");
	assert.equal(current.label, "Demo counsellor B");
	assert.equal(current.kind, "Review demo options");
	await capture("leads");
	await page.getByLabel("Confirmed age").check();
	await page.fill('input[name="contact"]', enquiry.contact);
	await page.locator('input[name="due"]').first().fill(enquiry.due);
	await page.getByRole("button", { name: "Save enquiry" }).click();
	await page
		.getByRole("heading", { name: "Review matching enquiry" })
		.waitFor({ timeout: 10000 });
	await capture("duplicate");
	await page.getByLabel(/I verified/).check();
	await page.getByRole("button", { name: "Record repeat enquiry" }).click();
	await page.getByText("Activity timeline (5)").waitFor({ timeout: 10000 });
	const repeated = (await getPipeline()).leads[0];
	assert.equal(repeated.due, current.due);
	assert.equal(repeated.owner, current.owner);
	const summary = "/api/v1/orgs/northstar/reports/overview";
	assert.equal(
		(await api.get(summary.replace("northstar", "vertex"))).status(),
		404,
	);
	const stats = checked(
		contracts.summary,
		await (await api.get(summary)).json(),
	);
	assert.equal(stats.total, 1);
	assert.equal(stats.qualified, 1);
	assert.equal(stats.open, 1);
	assert.equal(stats.overdue, 0);
	assert.ok(process.env.COMPOSE_PROJECT_NAME?.startsWith("orvex-smoke-"));
	const fixture = new pg.Client({
		host: "127.0.0.1",
		port: 55432,
		user: "postgres",
		database: "orvex",
		password: process.env.POSTGRES_PASSWORD,
	});
	await fixture.connect();
	try {
		await fixture.query(
			"UPDATE admissions.tasks SET due_at=now()-interval '10 minutes' WHERE lead_id=$1 AND status='OPEN'",
			[current.id],
		);
		for (let i = 0; i < 25; i++) {
			if ((await (await api.get(summary)).json()).escalated === 1) break;
			await delay(250);
		}
		assert.equal(
			(
				await fixture.query(
					"SELECT id FROM admissions.outbox_events WHERE event_type='task.escalated.v1'",
				)
			).rowCount,
			1,
		);
		await page.goto("/app/northstar/overview");
		await page
			.locator('a[href$="stage=ESCALATED"]')
			.getByText("1", { exact: true })
			.waitFor({ timeout: 10000 });
		await capture("metrics");
		await page.locator('a[href$="stage=ESCALATED"]').click();
		await page.getByText(/Escalated to owner/).waitFor({ timeout: 10000 });
		assert.equal(
			(
				await fixture.query(
					"SELECT id FROM admissions.audit_events WHERE action='task.escalated'",
				)
			).rowCount,
			1,
		);
	} finally {
		await fixture.end();
	}
	const closeKey = crypto.randomUUID();
	const close = { action: "transition", to: "LOST" };
	for (let i = 0; i < 2; i++)
		assert.equal((await sendLead(close, closeKey, leadPath, 5)).status(), 200);
	const closed = (await getPipeline()).leads[0];
	assert.equal(closed.due, null);
	assert.equal(closed.version, 6);
	assert.equal((await (await api.get(summary)).json()).escalated, 0);
	assert.equal(
		(
			await sendLead({
				...enquiry,
				owner: initial.staff[1].id,
				contact: "pagination@example.invalid",
			})
		).status(),
		201,
	);
	const firstPage = await (await api.get(crm + "?limit=1")).json();
	assert.ok(firstPage.nextCursor);
	const nextPage = crm + "?limit=1&after=" + firstPage.nextCursor;
	const secondPage = await (await api.get(nextPage)).json();
	assert.equal(secondPage.leads[0].id, current.id);
	assert.notEqual(firstPage.leads[0].id, current.id);
	assert.equal(secondPage.nextCursor, null);
	assert.equal((await api.get(nextPage + "a")).status(), 422);
	assert.equal((await api.get(nextPage + "&stage=NEW")).status(), 422);
	const added = await sendLead({
		...enquiry,
		owner: initial.staff[1].id,
		contact: "queue@example.invalid",
	});
	assert.equal(added.status(), 201);
	checked(contracts.saved, await added.json());
	const queueUrl = "/api/v1/orgs/northstar/tasks?limit=1";
	const queued = checked(
		contracts.pipelineResponse,
		await (await api.get(queueUrl)).json(),
	);
	assert.ok(queued.nextCursor);
	const more = checked(
		contracts.pipelineResponse,
		await (await api.get(queueUrl + "&after=" + queued.nextCursor)).json(),
	);
	assert.equal(more.nextCursor, null);
	assert.notEqual(more.leads[0].id, queued.leads[0].id);
	const invalidCursor = await api.get(crm + "?after=" + queued.nextCursor);
	assert.equal(invalidCursor.status(), 422);
	checked(contracts.problem, await invalidCursor.json());
	const setup = "/api/v1/orgs/northstar/setup";
	assert.equal(
		(await api.get(setup.replace("northstar", "vertex"))).status(),
		404,
	);
	await page.goto("/onboarding");
	await page.getByLabel("Branch name").fill("Demo East");
	await page.getByLabel("City").fill("Nashik");
	await page.locator('input[name="opens"]').first().fill("09:00");
	await page.locator('input[name="closes"]').first().fill("17:00");
	await page.getByRole("button", { name: "Add branch" }).click();
	await page
		.getByRole("heading", { name: "Demo East" })
		.waitFor({ timeout: 10000 });
	const branch = checked(
		setupState,
		await (await api.get(setup)).json(),
	).branches.find((b) => b.name === "Demo East");
	const hourCommand = {
		action: "hours",
		id: branch.id,
		opens: "10:00",
		closes: "18:00",
	};
	const hourHeaders = {
		...headers,
		"Idempotency-Key": crypto.randomUUID(),
		"If-Match": '"1"',
	};
	for (let i = 0; i < 2; i++)
		assert.equal(
			(
				await api.post(setup, { headers: hourHeaders, data: hourCommand })
			).status(),
			200,
		);
	assert.equal(
		(
			await api.post(setup, {
				headers: { ...hourHeaders, "Idempotency-Key": crypto.randomUUID() },
				data: hourCommand,
			})
		).status(),
		409,
	);
	await page.reload();
	await page.getByText(/10:00 – 18:00 IST/).waitFor({ timeout: 10000 });
	await page.getByLabel("Assigned branch").selectOption(branch.id);
	await capture("setup");
	await page.getByRole("button", { name: "Create invitation" }).click();
	const inviteCode = await page
		.getByLabel("Single-use code")
		.inputValue({ timeout: 10000 });
	await page.getByRole("button", { name: "Hide code" }).click();
	await page.getByText(/Demo East · Pending/).waitFor({ timeout: 10000 });
	await capture("invite");
	const guest = await browser.newContext({ baseURL });
	try {
		const invitePage = await guest.newPage();
		await invitePage.goto("/sign-in");
		await invitePage.getByText("Accept an invitation").click();
		await invitePage.getByLabel("Invitation code").fill(inviteCode);
		const started = invitePage.waitForResponse(
			(r) =>
				r.url() === baseURL + "/api/v1/auth/login" &&
				r.request().method() === "POST",
		);
		await invitePage
			.getByRole("button", { name: "Verify invited account" })
			.click();
		assert.equal((await started).status(), 302);
		await invitePage.waitForURL("http://127.0.0.1:58080/**");
		await invitePage.fill("#username", "invitee");
		await invitePage.fill("#password", process.env.ORVEX_INVITEE_PASSWORD);
		await invitePage.keyboard.press("Enter");
		await invitePage
			.getByRole("link", { name: "My tasks" })
			.waitFor({ timeout: 20000 });
		assert.equal((await guest.request.get(setup)).status(), 403);
		assert.equal((await guest.request.get(crm)).status(), 403);
		assert.equal(
			(await (await guest.request.get("/api/v1/orgs/northstar/tasks")).json())
				.leads.length,
			0,
		);
		await page.reload();
		await page.getByText(/Demo East · Accepted/).waitFor({ timeout: 10000 });
		const archiveHeaders = {
			...headers,
			"If-Match": '"2"',
			"Idempotency-Key": crypto.randomUUID(),
		};
		assert.equal(
			(
				await api.post(setup, {
					headers: archiveHeaders,
					data: { action: "archive", id: branch.id, confirmed: true },
				})
			).status(),
			409,
		);
		await page
			.getByText("Revoke access for Demo counsellor C", { exact: true })
			.click();
		await page.getByLabel("Remove Demo counsellor C").check();
		await page.getByRole("button", { name: "Confirm revocation" }).click();
		await page
			.getByText(/Demo East · Access revoked/)
			.waitFor({ timeout: 10000 });
		assert.equal(
			(await guest.request.get("/api/v1/orgs/northstar/tasks")).status(),
			404,
		);
		assert.equal((await guest.request.get(session)).status(), 404);
		const east = page.locator("article").filter({
			has: page.getByRole("heading", { name: "Demo East", exact: true }),
		});
		await east.getByText("Archive branch", { exact: true }).click();
		await east.getByLabel("Archive Demo East").check();
		await east.getByRole("button", { name: "Confirm archive" }).click();
		await page
			.getByRole("heading", { name: "Archived branches" })
			.waitFor({ timeout: 10000 });
		await capture("team");
	} finally {
		await guest.close();
	}
	await page.reload();
	await page.getByText(/Demo East · Accepted/).waitFor({ timeout: 10000 });
	await page.getByRole("link", { name: /Workspace overview/ }).click();
	await page
		.locator('a[href$="stage=ESCALATED"]')
		.getByText("0", { exact: true })
		.waitFor({ timeout: 15000 });
	await page.getByRole("button", { name: "Refresh history" }).waitFor();
	const [logoutResponse] = await Promise.all([
		page.waitForResponse(
			(r) => r.url() === baseURL + logout && r.request().method() === "POST",
			{ timeout: 12000 },
		),
		page.getByRole("button", { name: /Sign out/ }).click(),
	]);
	assert.equal(logoutResponse.status(), 204);
	await page.waitForURL(baseURL + "/sign-in", { timeout: 15000 });
	await context.addCookies([sid]);
	assert.equal((await api.get(session)).status(), 401);
	const widget = "http://127.0.0.1:3100/api/v1/public/widget";
	const origin = "http://127.0.0.1:3100";
	assert.equal(
		(
			await api.post(widget + "/sessions", {
				headers: { origin: "https://example.invalid" },
			})
		).status(),
		403,
	);
	const exchange = async (data) =>
		api.post(widget + "/sessions", { headers: { origin }, data });
	assert.equal((await exchange({})).status(), 403);
	const badFrame = await api.get(origin + "/embed/northstar", {
		headers: { Referer: "http://127.0.0.1:3200/", "Sec-Fetch-Dest": "iframe" },
	});
	assert.equal(badFrame.status(), 403);
	const openFrame = async (url) => {
		const issued = page.waitForResponse(
			(r) => r.url() === widget + "/sessions",
			{ timeout: 15000 },
		);
		await page.goto(url);
		const response = await issued;
		assert.equal(response.status(), 200);
		const bootstrap = response.request().postDataJSON();
		assert.equal((await exchange(bootstrap)).status(), 403);
		return checked(contracts.visitor, await response.json());
	};
	const otherVisit = await openFrame("http://127.0.0.1:3200/");
	assert.equal(otherVisit.courses.length, 0);
	const visit = await openFrame("/enquire");
	const web = {
		adult: true,
		consent: true,
		course: visit.courses[0].id,
		contact: "visitor@example.invalid",
		notice: "web-demo-v1",
	};
	checked(contracts.visitor, visit);
	assert.equal(
		(
			await api.post(widget + "/enquiries", {
				headers: { origin, Authorization: otherVisit.token },
				data: web,
			})
		).status(),
		404,
	);
	for (const invalid of [
		{ adult: false },
		{ consent: false },
		{ notice: "expired" },
		{ orgId: "other" },
	]) {
		assert.equal(
			(
				await api.post(widget + "/enquiries", {
					headers: { origin, Authorization: visit.token },
					data: { ...web, ...invalid },
				})
			).status(),
			422,
		);
	}
	assert.equal(
		(
			await api.post(widget + "/enquiries", { headers: { origin }, data: web })
		).status(),
		401,
	);
	const frame = page.frameLocator("iframe");
	await frame
		.locator("select[name=age]")
		.selectOption("other", { timeout: 15000 });
	assert.equal(await frame.locator("input[name=contact]").isVisible(), false);
	await frame.locator("select[name=age]").selectOption("adult");
	await frame.locator("input[name=contact]").fill(web.contact);
	await frame.locator("input[name=consent]").check();
	await capture("enquiry");
	await frame.getByRole("button", { name: "Request staff review" }).click();
	await frame.getByText(/Enquiry received/).waitFor({ timeout: 10000 });
	const conversations = "/api/v1/orgs/northstar/conversations";
	const operator = await browser.newContext({ baseURL });
	try {
		const inboxPage = await operator.newPage();
		await inboxPage.goto("/sign-in");
		await inboxPage.getByRole("link", { name: /Continue/ }).click();
		await inboxPage.fill("#username", "counsellor");
		await inboxPage.fill("#password", process.env.ORVEX_COUNSELLOR_PASSWORD);
		await inboxPage.keyboard.press("Enter");
		await inboxPage.getByRole("link", { name: "Inbox", exact: true }).click();
		await inboxPage
			.getByText("Manual queue", { exact: true })
			.waitFor({ timeout: 15000 });
		const operatorApi = operator.request;
		const getThread = async () =>
			(await (await operatorApi.get(conversations)).json())[0];
		const thread = await getThread();
		assert.equal(thread.unread, 1);
		await inboxPage.getByText(/Live updates/).waitFor({ timeout: 12000 });
		await inboxPage.getByRole("button", { name: "Mark as read" }).click();
		await inboxPage
			.getByText(/0 unread in this list/)
			.waitFor({ timeout: 8000 });
		const operatorSession = await (await operatorApi.get(session)).json();
		const postMessage = (
			version,
			epoch,
			action,
			text,
			key = crypto.randomUUID(),
		) =>
			operatorApi.post(conversations + "/" + thread.id, {
				headers: {
					origin: baseURL,
					"X-CSRF-Token": operatorSession.csrf,
					"Idempotency-Key": key,
					"If-Match": '"' + version + '"',
				},
				data: { action, epoch, text },
			});
		assert.equal(
			(
				await operatorApi.get(conversations.replace("northstar", "vertex"))
			).status(),
			404,
		);
		assert.equal(
			(await postMessage(1, 1, "REPLY", "Cannot send yet")).status(),
			403,
		);
		await inboxPage.getByRole("button", { name: "Take over" }).click();
		await inboxPage.getByLabel("Web reply").waitFor({ timeout: 10000 });
		await inboxPage.getByLabel("Web reply").fill("Staff draft only");
		await inboxPage.getByRole("button", { name: "Save private draft" }).click();
		await inboxPage.getByText("Your saved draft").waitFor({ timeout: 8000 });
		await inboxPage.reload();
		await inboxPage.getByText("Your saved draft").click();
		await inboxPage
			.getByRole("button", { name: "Load draft into reply" })
			.click();
		assert.equal(
			await inboxPage.getByLabel("Web reply").inputValue(),
			"Staff draft only",
		);
		assert.equal((await getThread()).unread, 0);
		assert.equal((await postMessage(2, 1, "REPLY", "Old epoch")).status(), 409);
		await inboxPage.getByLabel(/Internal note/).fill("Private demo note");
		await inboxPage.getByRole("button", { name: "Save internal note" }).click();
		await inboxPage
			.locator('li[data-kind="NOTE"]')
			.getByText("Private demo note", { exact: true })
			.waitFor({ timeout: 10000 });
		await inboxPage
			.getByLabel("Web reply")
			.fill("Which learning mode do you prefer?");
		const [posted] = await Promise.all([
			inboxPage.waitForResponse(
				(r) =>
					r.url().endsWith(conversations + "/" + thread.id) &&
					r.request().method() === "POST",
				{ timeout: 10000 },
			),
			inboxPage.getByRole("button", { name: "Post web reply" }).click(),
		]);
		assert.equal(posted.status(), 200, "Staff reply commit");
		assert.equal((await getThread()).version, 4);
		const [fetched] = await Promise.all([
			page.waitForResponse((r) => r.url() === widget + "/messages", {
				timeout: 10000,
			}),
			frame.getByRole("button", { name: "Check replies" }).click(),
		]);
		assert.equal(fetched.status(), 200, "Widget reply read");
		assert.equal((await fetched.json()).length, 1, "Visible reply count");
		await frame
			.getByText("Which learning mode do you prefer?", { exact: true })
			.waitFor({ timeout: 18000 });
		const replies = async (token) =>
			api.get(widget + "/messages", { headers: { Authorization: token } });
		const visible = await (await replies(visit.token)).json();
		assert.deepEqual(
			visible.map((e) => e.text),
			["Which learning mode do you prefer?"],
		);
		assert.deepEqual(await (await replies(otherVisit.token)).json(), []);
		assert.equal((await replies("invalid")).status(), 401);
		await inboxPage.reload();
		await inboxPage.getByText("Private demo note", { exact: true }).waitFor();
		await inboxPage.getByText(/Live updates/).waitFor({ timeout: 10000 });
		const incoming = "I prefer classroom training.";
		await frame.getByLabel("Message for staff").fill(incoming);
		const [sent] = await Promise.all([
			page.waitForResponse(
				(r) =>
					r.url() === widget + "/messages" && r.request().method() === "POST",
				{ timeout: 10000 },
			),
			frame.getByRole("button", { name: "Send message" }).click(),
		]);
		assert.equal(sent.status(), 200);
		await inboxPage
			.getByText(incoming, { exact: true })
			.waitFor({ timeout: 9000 });
		await inboxPage
			.getByText(/1 unread in this list/)
			.waitFor({ timeout: 5000 });
		const repeat = await api.post(widget + "/messages", {
			headers: { origin, Authorization: visit.token },
			data: sent.request().postDataJSON(),
		});
		assert.equal(repeat.status(), 200);
		assert.equal((await getThread()).version, 5);
		await frame.getByLabel("Message for staff").fill("STOP");
		await frame.getByRole("button", { name: "Send message" }).click();
		await frame
			.getByText(/Web permission withdrawn/)
			.waitFor({ timeout: 10000 });
		assert.equal((await postMessage(5, 2, "REPLY", "Blocked")).status(), 403);
		assert.equal(
			(
				await api.post(widget + "/messages", {
					headers: { origin, Authorization: visit.token },
					data: { text: "After withdrawal", commandId: crypto.randomUUID() },
				})
			).status(),
			403,
		);
		assert.deepEqual(await (await replies(visit.token)).json(), []);
		const release = crypto.randomUUID();
		for (let i = 0; i < 2; i++)
			assert.equal(
				(await postMessage(5, 2, "RELEASE", undefined, release)).status(),
				200,
			);
		const released = await getThread();
		assert.equal(released.control, "OFF");
		assert.equal(released.version, 6);
		assert.equal(released.canReply, false);
	} finally {
		await operator.close();
	}
	await frame.getByText(/Web permission withdrawn/).waitFor({ timeout: 10000 });
	await frame.getByLabel("Request type").selectOption("ERASE");
	await frame.getByRole("button", { name: "Submit privacy request" }).click();
	await frame
		.getByText(/Identity verification is pending/)
		.waitFor({ timeout: 8000 });
	const privacy = "/api/v1/orgs/northstar/privacy-requests";
	const requestRight = (data) =>
		api.post(widget + "/privacy-requests", {
			headers: { origin, Authorization: visit.token },
			data,
		});
	assert.equal((await requestRight({ kind: "ERASE" })).status(), 204);
	assert.equal(
		(await requestRight({ kind: "ACCESS", lead: current.id })).status(),
		422,
	);
	await context.clearCookies();
	await page.goto("/sign-in");
	await page.getByRole("link", { name: /Continue/ }).click();
	await page.fill("#username", "owner");
	await page.fill("#password", process.env.ORVEX_DEMO_PASSWORD);
	await page.keyboard.press("Enter");
	await page.getByRole("link", { name: "Inbox", exact: true }).click();
	await page
		.getByText("Private demo note", { exact: true })
		.waitFor({ timeout: 15000 });
	const ownerThread = (await (await api.get(conversations)).json())[0];
	assert.equal(ownerThread.draft, null);
	assert.equal(ownerThread.unread, 2);
	await capture("inbox");
	await page
		.getByRole("link", { name: "Privacy requests" })
		.click({ timeout: 20000 });
	await page
		.getByRole("heading", { name: "Deletion request" })
		.waitFor({ timeout: 15000 });
	const cases = await (await api.get(privacy)).json();
	assert.equal(cases.length, 1);
	assert.equal(
		(await api.get(privacy.replace("northstar", "vertex"))).status(),
		404,
	);
	await page.getByRole("button", { name: "Start review" }).click();
	await page.getByText(/Review started/).waitFor({ timeout: 8000 });
	await capture("privacy-queue");
	await page.getByRole("link", { name: "Review linked enquiry" }).click();
	await page.getByText("Record contact opt-out", { exact: true }).click();
	await page.getByLabel("The contact asked us to stop outreach").check();
	await page.getByRole("button", { name: "Block outreach" }).click();
	await page.getByText(/Do not contact/).waitFor({ timeout: 8000 });
	await capture("optout");
	const again = await openFrame("/enquire");
	assert.equal(
		(
			await api.post(widget + "/enquiries", {
				headers: { origin, Authorization: again.token },
				data: web,
			})
		).status(),
		204,
	);
	const afterStop = (await getPipeline()).leads.filter(
		(l) => l.id === cases[0].lead,
	);
	assert.equal(afterStop.length, 1);
	assert.equal(afterStop[0].suppressed, true);
	assert.equal(afterStop[0].stage, "NEW");
	assert.ok(afterStop[0].due);
	await context.clearCookies();
	await page.goto("/sign-in");
	await page.getByRole("link", { name: /Continue/ }).click();
	await page.fill("#username", "counsellor");
	await page.fill("#password", process.env.ORVEX_COUNSELLOR_PASSWORD);
	await page.keyboard.press("Enter");
	await page.getByRole("link", { name: "My tasks" }).click({ timeout: 20000 });
	await page.getByText(/Web enquiry/).waitFor({ timeout: 10000 });
	assert.equal((await api.get(crm)).status(), 403);
	assert.equal((await api.get(summary)).status(), 403);
	assert.equal((await api.get(courses)).status(), 403);
	const staffSession = await (await api.get(session)).json();
	assert.equal((await api.get(privacy)).status(), 403);
	await page.getByText(/Do not contact/).waitFor({ timeout: 8000 });
	const staffHeaders = {
		...headers,
		"X-CSRF-Token": staffSession.csrf,
		"If-Match": '"5"',
		"Idempotency-Key": crypto.randomUUID(),
	};
	assert.equal(
		(
			await api.post(crm + leadPath, {
				headers: staffHeaders,
				data: {
					action: "followup",
					kind: "Review enquiry",
					due: enquiry.due,
					reason: "Review completed",
				},
			})
		).status(),
		404,
	);
	assert.equal(
		(await api.post(crm, { headers: staffHeaders, data: enquiry })).status(),
		403,
	);
	await capture("tasks");
	assert.equal(
		await page.getByRole("link", { name: "Institute setup" }).count(),
		0,
	);
	assert.equal(
		await page.locator('nav a[aria-current="page"]').innerText(),
		"Tasks",
	);
	await page.getByText("Snooze task", { exact: true }).click();
	await page.getByLabel("Snooze until (IST)").fill("2098-01-01T12:00");
	await page
		.getByLabel("Reason for snoozing")
		.selectOption("Requested later review");
	await page.getByRole("button", { name: "Save snooze" }).click();
	await page.getByText("Task snoozed.").waitFor({ timeout: 10000 });
	await page.reload();
	await page.getByText(/2098/).waitFor({ timeout: 10000 });
	const snoozed = checked(
		contracts.pipelineResponse,
		await (await api.get("/api/v1/orgs/northstar/tasks")).json(),
	).leads;
	assert.equal(snoozed.length, 1);
	assert.equal(
		new Date(snoozed[0].due).toISOString(),
		"2098-01-01T06:30:00.000Z",
	);
	assert.match(snoozed[0].history[0].detail, /Requested later review/);
	await capture("snoozed");
	await page.getByText("Complete follow-up", { exact: true }).click();
	await page.getByLabel("Next due (IST)").fill("2098-02-01T11:00");
	await page.selectOption('select[name="kind"]', "Discuss course");
	await page
		.getByRole("button", { name: "Complete and schedule next" })
		.click();
	await page
		.getByRole("heading", { name: "Discuss course" })
		.waitFor({ timeout: 10000 });
	// Exercise the rate-limit boundary on this disposable server only.
	let status = 200;
	for (let n = 0; n < 121 && status === 200; n++)
		status = (await api.get("/api/v1/health")).status();
	assert.equal(status, 429);
	assert.equal((await api.get(session)).status(), 200);
	assert.equal(
		(await api.post(logout, { headers: staffHeaders })).status(),
		204,
	);
	assert.equal((await api.get(session)).status(), 401);
	console.log(
		"Business limit reached; session lookup and revocation remained available",
	);
	assert.deepEqual(violations, []);
	console.log(
		"Login, membership, CSRF, logout replay and responsive checks passed",
	);
} finally {
	worker?.kill();
	server.kill();
	await browser?.close();
}
