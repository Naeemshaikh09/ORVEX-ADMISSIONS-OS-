"use client";
import { WorkspaceNav } from "../../../workspace-nav";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
	type Pipeline,
	kinds,
	moves,
	outcomes,
} from "../../../../../../packages/runtime/src/leads";
const endpoint = "/api/v1/orgs/northstar/leads";
type Lead = Pipeline["leads"][number];
const date = new Intl.DateTimeFormat("en-IN", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Asia/Kolkata",
});
async function request(url: string, options?: RequestInit) {
	const res = await fetch(url, { ...options, cache: "no-store" });
	if (res.status === 401) {
		location.replace("/sign-in");
		throw Error("Sign in required");
	}
	const result = await res.json();
	if (!res.ok)
		throw Object.assign(Error(result.title ?? "Request failed"), {
			existing: result.existing,
		});
	return result;
}
function Task() {
	return (
		<>
			<label>
				Next action
				<select name="kind">
					{kinds.map((k) => (
						<option key={k}>{k}</option>
					))}
				</select>
			</label>
			<label>
				Due (IST)
				<input name="due" type="datetime-local" required />
			</label>
		</>
	);
}
export default function Leads() {
	const [data, setData] = useState<Pipeline>();
	const [course, setCourse] = useState("");
	const [stage, setStage] = useState("");
	const [duplicate, setDuplicate] = useState<Lead>();
	const intake = useRef<HTMLFormElement>(null);
	const [filter, setFilter] = useState("");
	const [csrf, setCsrf] = useState("");
	const [busy, setBusy] = useState(false);
	const [notice, setNotice] = useState("");
	const [error, setError] = useState("");
	const retry = useRef<{ payload: string; key: string } | null>(null);
	useEffect(() => {
		const controller = new AbortController();
		const opts = { signal: controller.signal };
		const params = new URLSearchParams(location.search);
		const initial = params.get("stage") ?? "";
		setStage(initial);
		Promise.all([
			request(
				`${endpoint}?${new URLSearchParams({ stage: initial, id: params.get("id") ?? "" })}`,
				opts,
			),
			request("/api/v1/auth/session", opts),
		])
			.then(([p, s]) => {
				if (controller.signal.aborted) return;
				setData(p);
				setCsrf(s.csrf);
				setCourse(p.courses[0]?.id ?? "");
			})
			.catch((e) => {
				if (!controller.signal.aborted) setError(e.message);
			});
		const restore = (e: PageTransitionEvent) => {
			if (e.persisted) location.reload();
		};
		window.addEventListener("pageshow", restore);
		return () => {
			controller.abort();
			window.removeEventListener("pageshow", restore);
		};
	}, []);
	async function load(next: string, after = "") {
		if (busy) return;
		setBusy(true);
		setError("");
		try {
			const result: Pipeline = await request(
				`${endpoint}?${new URLSearchParams({ stage: next, after })}`,
			);
			setData(
				after && data
					? { ...result, leads: [...data.leads, ...result.leads] }
					: result,
			);
			setStage(next);
			history.replaceState(null, "", `?stage=${encodeURIComponent(next)}`);
		} catch {
			setError("Unable to load leads. Reload to retry.");
		} finally {
			setBusy(false);
		}
	}
	async function save(
		e: FormEvent<HTMLFormElement>,
		action: string,
		lead?: Lead,
	) {
		e.preventDefault();
		if (busy) return;
		const form = e.currentTarget;
		const values = Object.fromEntries(new FormData(form));
		const body = JSON.stringify({
			...values,
			action,
			...(action === "create" ? { adult: values.adult === "on" } : {}),
			...(action === "repeat" || action === "optout"
				? { confirmed: values.confirmed === "on" }
				: {}),
		});
		const payload = JSON.stringify([lead?.id, lead?.version, body]);
		const key =
			retry.current?.payload === payload
				? retry.current.key
				: crypto.randomUUID();
		retry.current = { payload, key };
		setBusy(true);
		setError("");
		setNotice("");
		try {
			await request(lead ? `${endpoint}/${lead.id}` : endpoint, {
				method: "POST",
				body,
				headers: {
					"Content-Type": "application/json",
					"Idempotency-Key": key,
					"X-CSRF-Token": csrf,
					...(lead ? { "If-Match": `"${lead.version}"` } : {}),
				},
			});
			retry.current = null;
			form.reset();
			if (action === "repeat") intake.current?.reset();
			setFilter("");
			setStage("");
			setDuplicate(undefined);
			history.replaceState(null, "", location.pathname);
			setNotice(
				action === "optout"
					? "Contact blocked across this institute. Internal tasks retained."
					: action === "repeat"
						? "Repeat enquiry recorded. Existing task and assignment retained."
						: lead
							? "Lead updated."
							: "Enquiry saved.",
			);
			setData(await request(endpoint));
		} catch (err) {
			if (
				err instanceof Error &&
				"existing" in err &&
				typeof err.existing === "string"
			) {
				const preview = await request(
					`${endpoint}?id=${encodeURIComponent(err.existing)}`,
				).catch(() => null);
				const match = preview?.leads[0];
				if (match?.due) {
					setDuplicate(match);
					requestAnimationFrame(() =>
						document.getElementById("review")?.focus(),
					);
					return;
				}
			}
			setError(err instanceof Error ? err.message : "Unable to save. Retry.");
		} finally {
			setBusy(false);
		}
	}
	const selected = data?.courses.find((c) => c.id === course);
	const branch = selected?.branch;
	const staff = (id?: string) =>
		data?.staff.filter((s) => s.branch === id) ?? [];
	const visible = data?.leads.filter((l) =>
		[l.label, l.course, l.contact]
			.join(" ")
			.toLowerCase()
			.includes(filter.trim().toLowerCase()),
	);
	return (
		<section className="workspace catalogue crm">
			<WorkspaceNav current="leads" owner={!!data} />
			<h1>Lead pipeline</h1>
			<p>Northstar Skills Lab · Manual enquiries · Fictional adults only</p>
			<output>{notice}</output>
			{duplicate && (
				<article>
					<h2 id="review" tabIndex={-1}>
						Review matching enquiry
					</h2>
					<p>
						{duplicate.contact} · {duplicate.course} · {duplicate.stage}
					</p>
					<p>
						Keep {duplicate.label} and the existing follow-up: {duplicate.kind}{" "}
						{duplicate.due && date.format(new Date(duplicate.due))} IST. The new
						assignment and due time will not be saved.
					</p>
					<form onSubmit={(e) => save(e, "repeat", duplicate)}>
						<fieldset>
							<legend>Confirm match</legend>
							<label>
								<input type="checkbox" name="confirmed" required />I verified
								this is the same adult and enquiry.
							</label>
						</fieldset>
						<button type="submit" disabled={busy}>
							Record repeat enquiry
						</button>
						<button
							type="button"
							className="quiet"
							disabled={busy}
							onClick={() => {
								setDuplicate(undefined);
								setError("");
							}}
						>
							Cancel review
						</button>
					</form>
				</article>
			)}
			{error && (
				<p role="alert">
					{error}{" "}
					<button
						type="button"
						className="quiet"
						onClick={() => location.reload()}
					>
						Reload
					</button>
				</p>
			)}
			{!data && !error && <p>Loading leads…</p>}
			{data && (
				<div className={duplicate ? "reviewing" : "panels"}>
					<article hidden={!!duplicate}>
						<h2>New enquiry</h2>
						{!course ? (
							<p>Publish a valid course first.</p>
						) : (
							<form ref={intake} onSubmit={(e) => save(e, "create")}>
								<fieldset>
									<legend>Eligibility</legend>
									<label>
										<input type="checkbox" name="adult" required />
										Confirmed age 18+
									</label>
								</fieldset>
								<p>
									Unknown or under 18? Stop here and refer to staff. No
									marketing consent is recorded.
								</p>
								<label>
									Contact email or phone
									<input
										name="contact"
										required
										maxLength={254}
										autoComplete="off"
										placeholder="learner@example.invalid"
									/>
								</label>
								<label>
									Course
									<select
										name="course"
										aria-describedby="selected-course"
										value={course}
										onChange={(e) => setCourse(e.target.value)}
									>
										{data.courses.map((c) => (
											<option key={c.id} value={c.id}>
												{c.name}
											</option>
										))}
									</select>
								</label>
								<p id="selected-course">{selected?.name}</p>
								<label>
									Counsellor
									<select name="owner" required key={branch}>
										{staff(branch).map((s) => (
											<option key={s.id} value={s.id}>
												{s.label}
											</option>
										))}
									</select>
								</label>
								<Task />
								{!staff(branch).length && (
									<p>No active counsellor for this branch.</p>
								)}
								<button type="submit" disabled={busy || !staff(branch).length}>
									Save enquiry
								</button>
							</form>
						)}
					</article>
					<div>
						<h2>Recent leads ({visible?.length})</h2>
						<p>Newest enquiries first · Times in IST</p>
						<label>
							Search loaded leads by course, counsellor or masked contact
							<input
								type="search"
								value={filter}
								onChange={(e) => setFilter(e.target.value)}
							/>
						</label>
						<label>
							Stage or task status
							<select
								value={stage}
								disabled={busy}
								onChange={(e) => load(e.target.value)}
							>
								<option value="">All stages</option>
								<option value="OPEN">Open tasks</option>
								<option value="OVERDUE">Overdue tasks</option>
								<option value="ESCALATED">Escalated tasks</option>
								{Object.keys(moves).map((s) => (
									<option key={s}>{s}</option>
								))}
							</select>
						</label>
						{!visible?.length && (
							<p>
								{stage || data.leads.length
									? "No matching leads."
									: "No enquiries yet."}
							</p>
						)}
						{visible?.map((l) => (
							<article key={l.id}>
								<small>{l.stage}</small>
								<h3>{l.contact}</h3>
								{l.suppressed ? (
									<strong>Do not contact · internal review only</strong>
								) : (
									<details>
										<summary>Record contact opt-out</summary>
										<p>
											Block outreach for this contact across all branches and
											courses. This does not close any enquiry. There is no
											staff override.
										</p>
										<form onSubmit={(e) => save(e, "optout", l)}>
											<fieldset>
												<legend>Confirm withdrawal</legend>
												<label>
													<input name="confirmed" type="checkbox" required />
													The contact asked us to stop outreach
												</label>
											</fieldset>
											<button type="submit" disabled={busy}>
												Block outreach
											</button>
										</form>
									</details>
								)}
								<p>
									{l.course} · {l.label}
								</p>
								{l.due && (
									<>
										<b>
											{l.escalated
												? "Escalated to owner · "
												: l.overdue
													? "Overdue · "
													: ""}
											{l.kind} · {date.format(new Date(l.due))}
										</b>
										<div key={l.version}>
											<details>
												<summary>Update stage</summary>
												{l.stage === "DEMO_BOOKED" && (
													<p>
														Demo booked. Stage changes require booking review.
													</p>
												)}
												<form onSubmit={(e) => save(e, "transition", l)}>
													<label>
														Confirmed outcome
														<select name="to" required defaultValue="">
															<option value="" disabled>
																Select an outcome
															</option>
															{moves[l.stage].map((s) => (
																<option key={s} value={s}>
																	{s} — {outcomes[s]}
																</option>
															))}
														</select>
													</label>
													<button
														type="submit"
														disabled={busy || l.stage === "DEMO_BOOKED"}
													>
														Record outcome
													</button>
												</form>
											</details>
											<details>
												<summary>Reassign counsellor</summary>
												{staff(l.branch).some((s) => s.id !== l.owner) ? (
													<form onSubmit={(e) => save(e, "assign", l)}>
														<label>
															New counsellor
															<select name="owner" required>
																{staff(l.branch)
																	.filter((s) => s.id !== l.owner)
																	.map((s) => (
																		<option key={s.id} value={s.id}>
																			{s.label}
																		</option>
																	))}
															</select>
														</label>
														<button type="submit" disabled={busy}>
															Reassign
														</button>
													</form>
												) : (
													<p>No other counsellor available.</p>
												)}
											</details>
											<details>
												<summary>Complete follow-up</summary>
												<form onSubmit={(e) => save(e, "followup", l)}>
													<label>
														Completion reason
														<select name="reason" required>
															<option>Review completed</option>
															<option>Discussion completed</option>
															<option>Demo options reviewed</option>
														</select>
													</label>
													<Task />
													<button type="submit" disabled={busy}>
														Complete and schedule next
													</button>
												</form>
											</details>
										</div>
									</>
								)}
								<details>
									<summary>Activity timeline ({l.history.length})</summary>
									<ol>
										{l.history.map((h) => (
											<li key={h.version}>
												{h.detail}
												<time dateTime={h.at}>
													{date.format(new Date(h.at))}
												</time>
											</li>
										))}
									</ol>
								</details>
							</article>
						))}
						{data.nextCursor && (
							<button
								type="button"
								disabled={busy}
								onClick={() => load(stage, data.nextCursor ?? "")}
							>
								Load older enquiries
							</button>
						)}
					</div>
				</div>
			)}
		</section>
	);
}
