"use client";
import { WorkspaceNav } from "../../../workspace-nav";
import { useEffect, useState } from "react";

const endpoint = "/api/v1/orgs/northstar/simulations";
const scenarios = {
	delivery: "Normal delivery",
	duplicate: "Duplicate and late updates",
	timeout: "Provider timeout",
	disabled: "Channel disabled",
};
type Run = {
	id: string;
	scenario: keyof typeof scenarios;
	status: string;
	created_at: string;
};
const date = new Intl.DateTimeFormat("en-IN", {
	day: "numeric",
	month: "short",
	hour: "2-digit",
	minute: "2-digit",
	timeZone: "Asia/Kolkata",
});

export default function Dashboard({ csrf }: { csrf: string }) {
	const [metrics, setMetrics] = useState<{
		total: number;
		qualified: number;
		open: number;
		overdue: number;
		escalated: number;
		asOf: string;
	} | null>();
	useEffect(() => {
		const controller = new AbortController();
		fetch("/api/v1/orgs/northstar/reports/overview", {
			cache: "no-store",
			signal: controller.signal,
		})
			.then(async (response) => {
				if (response.status === 401) return location.replace("/sign-in");
				if (!response.ok) throw Error();
				setMetrics(await response.json());
			})
			.catch(() => {
				if (!controller.signal.aborted) setMetrics(null);
			});
		return () => controller.abort();
	}, []);
	const [runs, setRuns] = useState<Run[]>();
	const [scenario, setScenario] = useState<keyof typeof scenarios>("delivery");
	const [busy, setBusy] = useState(false);
	const [retry, setRetry] = useState("");
	const [revision, setRevision] = useState(0);
	const [error, setError] = useState("");
	useEffect(() => {
		if (revision > 0) setError("");
		const controller = new AbortController();
		let timer: ReturnType<typeof setTimeout>;
		async function refresh() {
			try {
				const response = await fetch(endpoint, {
					cache: "no-store",
					signal: controller.signal,
				});
				if (response.status === 401) return location.replace("/sign-in");
				if (!response.ok) throw Error();
				const data: Run[] = await response.json();
				if (controller.signal.aborted) return;
				setRuns(data);
				setError("");
				if (data.some((r) => r.status === "QUEUED"))
					timer = setTimeout(refresh, 2500);
			} catch {
				if (!controller.signal.aborted) {
					setRuns(undefined);
					setError("Unable to load test history. Refresh to retry.");
				}
			}
		}
		refresh();
		return () => {
			controller.abort();
			clearTimeout(timer);
		};
	}, [revision]);
	async function run() {
		if (busy) return;
		const key = retry || crypto.randomUUID();
		setBusy(true);
		try {
			const response = await fetch(`${endpoint}/${scenario}`, {
				method: "POST",
				headers: { "Idempotency-Key": key, "X-CSRF-Token": csrf },
			});
			if (response.status === 401) return location.replace("/sign-in");
			if (!response.ok) throw Error();
			setRetry("");
			setRevision((n) => n + 1);
		} catch {
			setRetry(key);
		} finally {
			setBusy(false);
		}
	}
	return (
		<>
			<WorkspaceNav current="overview" owner />
			<div id="summary" tabIndex={-1}>
				<h2>Enquiries and follow-ups</h2>
				{metrics ? (
					<>
						<p>
							All branches · Current demo records ·{" "}
							{date.format(new Date(metrics.asOf))} IST
						</p>
						<div className="metrics">
							{(
								[
									["All enquiries", "total", ""],
									["Currently qualified", "qualified", "QUALIFIED"],
									["Open tasks", "open", "OPEN"],
									["Overdue", "overdue", "OVERDUE"],
									["Escalated", "escalated", "ESCALATED"],
								] as const
							).map(([label, key, stage]) => (
								<a key={key} href={`/app/northstar/leads?stage=${stage}`}>
									{label}
									<b>{metrics[key]}</b>
								</a>
							))}
						</div>
						<p>
							Each course enquiry counts once. Escalated tasks are included in
							overdue tasks.
						</p>
					</>
				) : metrics === null ? (
					<p role="alert">Counts unavailable. Reload to retry.</p>
				) : (
					<p>Loading current counts…</p>
				)}
			</div>
			<div className="summary">
				<div>
					<small>ENVIRONMENT</small>
					<b>Local demo</b>
				</div>
				<div>
					<small>LIVE MESSAGING</small>
					<b>Off</b>
				</div>
				<div>
					<small>LATEST TEST</small>
					<b>{runs ? (runs[0]?.status ?? "No tests yet") : "—"}</b>
				</div>
			</div>
			<div className="panels">
				<article
					id="simulator"
					tabIndex={-1}
					aria-labelledby="simulator-heading"
				>
					<h2 id="simulator-heading">Delivery simulator</h2>
					<p>
						Try a fictional message. No contacts or external services are used.
					</p>
					<label htmlFor="scenario">Test scenario</label>
					<select
						disabled={busy || !!retry}
						id="scenario"
						value={scenario}
						onChange={(e) =>
							setScenario(e.target.value as keyof typeof scenarios)
						}
					>
						{Object.entries(scenarios).map(([value, label]) => (
							<option key={value} value={value}>
								{label}
							</option>
						))}
					</select>
					<button type="button" aria-disabled={busy} onClick={run}>
						{busy
							? "Submitting…"
							: retry
								? "Retry same test"
								: "Run simulation"}
					</button>
					{retry && (
						<p role="alert">
							Submission not confirmed. Retry the same test to avoid a
							duplicate.
						</p>
					)}
				</article>
				<article id="history" tabIndex={-1} aria-labelledby="history-heading">
					<h2 id="history-heading">Test history</h2>
					<p>Latest 10 runs · IST</p>
					{error && <p role="alert">{error}</p>}
					<output aria-live="polite" aria-atomic="true">
						{!runs && !error ? (
							"Loading…"
						) : runs?.length === 0 ? (
							"No simulations yet. Choose a scenario to start."
						) : runs?.some((r) => r.status === "QUEUED") ? (
							"Queued. Check that the local worker is running."
						) : runs?.[0] ? (
							<span className="sr-only">
								{scenarios[runs[0].scenario]}: {runs[0].status}
							</span>
						) : null}
					</output>
					<ul>
						{runs?.map((r) => (
							<li key={r.id}>
								<div>
									{scenarios[r.scenario]}
									<time dateTime={r.created_at}>
										{date.format(new Date(r.created_at))}
									</time>
								</div>
								<b data-status={r.status}>{r.status}</b>
							</li>
						))}
					</ul>
					<button
						className="quiet"
						type="button"
						onClick={() => setRevision((n) => n + 1)}
					>
						Refresh history
					</button>
				</article>
			</div>
		</>
	);
}
