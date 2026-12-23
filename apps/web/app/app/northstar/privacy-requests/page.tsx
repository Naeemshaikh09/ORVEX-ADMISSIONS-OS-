"use client";
import { useEffect, useState, useRef } from "react";
import { WorkspaceNav } from "../../../workspace-nav";
import type { operations } from "../../../../../../spec/client";

type Queue =
	operations["listPrivacy"]["responses"][200]["content"]["application/json"];
const endpoint = "/api/v1/orgs/northstar/privacy-requests";
const labels = {
	ACCESS: "Access",
	EXPORT: "Export",
	ERASE: "Deletion",
	RECTIFY: "Correction",
};
const ist = new Intl.DateTimeFormat("en-IN", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Asia/Kolkata",
});
async function read(url: string, options: RequestInit = {}) {
	const response = await fetch(url, { ...options, cache: "no-store" });
	if (response.status === 401) location.replace("/sign-in");
	const result = await response.json();
	if (!response.ok) throw Error(result.title ?? "Unable to load requests.");
	return result;
}
export default function Privacy() {
	const [queue, setQueue] = useState<Queue>();
	const [csrf, setCsrf] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const keys = useRef(new Map<string, string>());
	useEffect(() => {
		const controller = new AbortController();
		const options = { signal: controller.signal };
		Promise.all([
			read(endpoint, options),
			read("/api/v1/auth/session", options),
		])
			.then(([requests, session]) => {
				if (!controller.signal.aborted) {
					setQueue(requests);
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
	async function review(item: Queue[number]) {
		if (busy) return;
		setBusy(true);
		setError("");
		const key = keys.current.get(item.id) ?? crypto.randomUUID();
		keys.current.set(item.id, key);
		try {
			await read(`${endpoint}/${item.id}`, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"X-CSRF-Token": csrf,
					"Idempotency-Key": key,
					"If-Match": `"${item.version}"`,
				},
				body: JSON.stringify({ action: "begin_review" }),
			});
			setQueue(await read(endpoint));
		} catch (err) {
			setError(err instanceof Error ? err.message : "Refresh and retry.");
		} finally {
			setBusy(false);
		}
	}
	return (
		<section className="workspace">
			<WorkspaceNav current="privacy-requests" owner={!!queue} />
			<h1>Privacy requests</h1>
			<p>First 50 requests · New requests first · IST</p>
			<p>
				Verify identity independently before acting. Starting a review does not
				verify, export, change or erase any data.
			</p>
			<button className="quiet" type="button" onClick={() => location.reload()}>
				Refresh queue
			</button>
			{error && <p role="alert">{error}</p>}
			{!queue && !error && <p>Checking access…</p>}
			{queue?.length === 0 && <p>No requests yet.</p>}
			<div className="panels">
				{queue?.map((item) => (
					<article key={item.id}>
						<small>Identity unverified</small>
						<h2>{labels[item.kind]} request</h2>
						<p>Received {ist.format(new Date(item.created))}</p>
						<a href={`/app/northstar/leads?id=${item.lead}`}>
							Review linked enquiry
						</a>
						{item.reviewed ? (
							<p>Review started {ist.format(new Date(item.reviewed))}</p>
						) : (
							<div>
								<button
									type="button"
									disabled={busy}
									onClick={() => review(item)}
								>
									Start review
								</button>
							</div>
						)}
					</article>
				))}
			</div>
		</section>
	);
}
