"use client";
import { WorkspaceNav } from "../../../workspace-nav";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
	kinds,
	type Pipeline,
} from "../../../../../../packages/runtime/src/leads";
const root = "/api/v1/orgs/northstar";
const date = new Intl.DateTimeFormat("en-IN", {
	timeZone: "Asia/Kolkata",
	dateStyle: "medium",
	timeStyle: "short",
});
async function request(url: string, options: RequestInit = {}) {
	const res = await fetch(url, { ...options, cache: "no-store" });
	if (res.status === 401) {
		location.replace("/sign-in");
		throw Error("Sign in required");
	}
	const result = await res.json();
	if (!res.ok) throw Error(result.title ?? "Unable to load tasks");
	return result;
}
export default function Tasks() {
	const [queue, setQueue] = useState<Pipeline["leads"]>();
	const [cursor, setCursor] = useState<string | null>(null);
	const [owner, setOwner] = useState(false);
	const [csrf, setCsrf] = useState("");
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const [notice, setNotice] = useState("");
	const retry = useRef({ payload: "", key: "" });
	useEffect(() => {
		const controller = new AbortController();
		const options = { signal: controller.signal };
		Promise.all([
			request(`${root}/tasks`, options),
			request("/api/v1/auth/session", options),
		])
			.then(([result, session]) => {
				if (!controller.signal.aborted) {
					setQueue(result.leads);
					setCursor(result.nextCursor);
					setOwner(session.role === "OWNER");
					setCsrf(session.csrf);
				}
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
	async function loadMore() {
		if (!cursor || busy) return;
		setBusy(true);
		setError("");
		try {
			const next: Pipeline = await request(
				`${root}/tasks?after=${encodeURIComponent(cursor)}`,
			);
			setQueue((old) =>
				Array.from(
					new Map(
						[...(old ?? []), ...next.leads].map((l) => [l.id, l]),
					).values(),
				),
			);
			setCursor(next.nextCursor);
			setNotice("More tasks loaded.");
		} catch (err) {
			setError(err instanceof Error ? err.message : "Refresh tasks to retry.");
		} finally {
			setBusy(false);
		}
	}
	async function complete(
		e: FormEvent<HTMLFormElement>,
		lead: Pipeline["leads"][number],
		action = "followup",
	) {
		e.preventDefault();
		if (busy) return;
		setBusy(true);
		setError("");
		setNotice("");
		const body = JSON.stringify({
			...Object.fromEntries(new FormData(e.currentTarget)),
			action,
		});
		const payload = JSON.stringify([lead.id, lead.version, body]);
		if (retry.current.payload !== payload)
			retry.current = { payload, key: crypto.randomUUID() };
		try {
			await request(`${root}/leads/${lead.id}`, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"X-CSRF-Token": csrf,
					"If-Match": `"${lead.version}"`,
					"Idempotency-Key": retry.current.key,
				},
				body,
			});
			setNotice(
				action === "snooze"
					? "Task snoozed."
					: "Completed and next action scheduled.",
			);
			const refreshed: Pipeline = await request(`${root}/tasks`);
			setQueue(refreshed.leads);
			setCursor(refreshed.nextCursor);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Reload to retry.");
		} finally {
			setBusy(false);
		}
	}
	return (
		<section className="workspace catalogue">
			<WorkspaceNav current="tasks" owner={owner} />
			<h1>Open tasks</h1>
			<p>Earliest due first · IST · Local demo, no outbound contact</p>
			<output>{notice}</output>
			{error && <p role="alert">{error}</p>}
			<button className="quiet" type="button" onClick={() => location.reload()}>
				Refresh tasks
			</button>
			{!queue && !error && <p>Loading tasks…</p>}
			{queue?.length === 0 && <p>No open tasks assigned.</p>}
			<div className="panels">
				{queue?.map((l) => (
					<article key={l.id + l.version}>
						<small>
							{l.source === "WEB_WIDGET" ? "Web enquiry" : "Manual enquiry"} ·{" "}
							{l.stage}
						</small>
						<h2>{l.kind}</h2>
						{l.suppressed && (
							<strong>Do not contact · internal review only</strong>
						)}
						<b>
							{l.escalated
								? "Escalated to owner · "
								: l.overdue
									? "Overdue · "
									: ""}
							{date.format(new Date(l.due ?? ""))}
						</b>
						<p>{l.course}</p>
						<p>
							{l.contact} · {l.label}
						</p>
						<details>
							<summary>Snooze task</summary>
							<form onSubmit={(e) => complete(e, l, "snooze")}>
								<label>
									Snooze until (IST)
									<input name="due" type="datetime-local" required />
								</label>
								<label>
									Reason for snoozing
									<select required name="reason" defaultValue="">
										<option value="" disabled>
											Choose a reason
										</option>
										<option>Requested later review</option>
										<option>Waiting for course details</option>
										<option>Staff scheduling conflict</option>
									</select>
								</label>
								<button type="submit" disabled={busy}>
									Save snooze
								</button>
							</form>
						</details>
						<details>
							<summary>Complete follow-up</summary>
							<form onSubmit={(e) => complete(e, l)}>
								<label>
									Completion reason
									<select name="reason">
										<option>Review completed</option>
										<option>Discussion completed</option>
										<option>Demo options reviewed</option>
									</select>
								</label>
								<label>
									Next action
									<select name="kind">
										{kinds.map((kind) => (
											<option key={kind}>{kind}</option>
										))}
									</select>
								</label>
								<label>
									Next due (IST)
									<input type="datetime-local" name="due" required />
								</label>
								<button type="submit" disabled={busy}>
									Complete and schedule next
								</button>
							</form>
						</details>
					</article>
				))}
			</div>
			{cursor && (
				<button disabled={busy} type="button" onClick={loadMore}>
					Load more tasks
				</button>
			)}
		</section>
	);
}
