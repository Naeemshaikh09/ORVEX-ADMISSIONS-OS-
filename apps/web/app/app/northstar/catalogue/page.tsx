"use client";
import { WorkspaceNav } from "../../../workspace-nav";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
	paise,
	draft,
	claims,
	type Catalogue,
} from "../../../../../../packages/runtime/src/catalogue";

const endpoint = "/api/v1/orgs/northstar/catalogue/courses";
const ist = new Intl.DateTimeFormat("en-IN", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: "Asia/Kolkata",
});
const currency = new Intl.NumberFormat("en-IN", {
	style: "currency",
	currency: "INR",
});
const fields = [
	["code", "Course code", 32],
	["title", "Course title", 120],
	["description", "Description", 500],
	["language", "Teaching language", 80],
	["prerequisites", "Prerequisites", 500],
	["feeTerms", "Fee inclusions and taxes", 500],
	["refundPolicy", "Cancellation and refund policy", 500],
] as const;
async function read(url: string, options?: RequestInit) {
	const response = await fetch(url, { cache: "no-store", ...options });
	if (response.status === 401) {
		location.replace("/sign-in");
		throw Error("Sign in required");
	}
	const result = await response.json();
	if (!response.ok) throw Error(result.title ?? "Request failed. Try again.");
	return result;
}
export default function Courses() {
	const [data, setData] = useState<Catalogue>();
	const [csrf, setCsrf] = useState("");
	const [message, setMessage] = useState("");
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const [editing, setEditing] = useState<Catalogue["courses"][number]>();
	const keys = useRef(new Map<string, string>());
	useEffect(() => {
		const controller = new AbortController();
		const options = { signal: controller.signal };
		Promise.all([
			read(endpoint, options),
			read("/api/v1/auth/session", options),
		])
			.then(([catalogue, session]) => {
				if (!controller.signal.aborted) {
					setData(catalogue);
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
	async function submit(
		url: string,
		body: object,
		version?: number,
		form?: HTMLFormElement,
	) {
		if (busy) return;
		setBusy(true);
		setError("");
		setMessage("");
		const payload = JSON.stringify(body);
		const fingerprint = JSON.stringify([url, payload, version]);
		const key = keys.current.get(fingerprint) ?? crypto.randomUUID();
		keys.current.set(fingerprint, key);
		try {
			await read(url, {
				method: "POST",
				body: payload,
				headers: {
					"Content-Type": "application/json",
					"Idempotency-Key": key,
					"X-CSRF-Token": csrf,
					...(version ? { "If-Match": `"${version}"` } : {}),
				},
			});
			keys.current.delete(fingerprint);
			form?.reset();
			if (url.endsWith("/revisions")) setEditing(undefined);
			setMessage(
				url.endsWith("/batches")
					? "Batch scheduled."
					: url.endsWith("/publish")
						? "Published in the local catalogue."
						: "Draft saved. Review the facts before publishing.",
			);
			setData(await read(endpoint));
		} catch (e) {
			setError(e instanceof Error ? e.message : "Unable to save. Retry.");
		} finally {
			setBusy(false);
		}
	}
	function create(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const form = new FormData(e.currentTarget);
		const { fee, durationHours, ...values } = Object.fromEntries(form);
		try {
			const parsed = draft.safeParse({
				...values,
				claims: form.getAll("claims"),
				...(editing ? { branchId: editing.branchId, code: editing.code } : {}),
				pricePaise: paise(String(fee)),
				durationHours: Number(durationHours),
			});
			if (!parsed.success) {
				setError(
					"Check " +
						parsed.error.issues.map((i) => i.path.join(".")).join(", ") +
						". Use non-empty values and a valid course code.",
				);
				return;
			}
			submit(
				editing ? `${endpoint}/${editing.id}/revisions` : endpoint,
				parsed.data,
				editing?.version,
				e.currentTarget,
			);
		} catch {
			setError("Enter rupees with up to two decimal places.");
		}
	}
	return (
		<section className="workspace catalogue">
			<WorkspaceNav current="catalogue" owner={!!data} />
			<h1>Course catalogue</h1>
			<p>Northstar Skills Lab · Owner review · Local demo</p>
			<output>{message}</output>
			{error && (
				<p role="alert">
					{error}{" "}
					<button
						type="button"
						className="quiet"
						onClick={() => location.reload()}
					>
						Reload catalogue
					</button>
				</p>
			)}
			{!data && !error && <p>Loading catalogue…</p>}
			{data && (
				<div className="panels">
					<article>
						<h2>{editing ? `Revise ${editing.code}` : "New course"}</h2>
						{!data.branches.length ? (
							<p>No active branch. Set up a branch before adding a course.</p>
						) : (
							<form key={editing?.id ?? "new"} onSubmit={create}>
								<label>
									Branch
									<select
										name="branchId"
										required
										defaultValue={editing?.branchId}
										disabled={!!editing}
									>
										{data.branches.map((b) => (
											<option key={b.id} value={b.id}>
												{b.name}
											</option>
										))}
									</select>
								</label>
								{fields.map(([name, label, max]) => (
									<label key={name}>
										{label}
										<input
											name={name}
											defaultValue={editing?.[name]}
											readOnly={!!editing && name === "code"}
											required
											maxLength={max}
											{...(name === "code"
												? {
														pattern: "[A-Za-z0-9][A-Za-z0-9_\\-]{0,31}",
														title:
															"Letters, digits, underscores and hyphens; start with a letter or digit.",
													}
												: {})}
										/>
									</label>
								))}
								<label>
									Mode
									<select name="mode" defaultValue={editing?.mode}>
										<option>Classroom</option>
										<option>Online</option>
										<option>Hybrid</option>
									</select>
								</label>
								<label>
									Duration (hours)
									<input
										type="number"
										min="1"
										max="100000"
										name="durationHours"
										defaultValue={editing?.durationHours}
										required
									/>
								</label>
								<label>
									Fee (₹)
									<input
										name="fee"
										defaultValue={
											editing
												? (Number(editing.pricePaise) / 100).toFixed(2)
												: ""
										}
										inputMode="decimal"
										maxLength={13}
										required
									/>
								</label>
								<label>
									Valid through (IST)
									<input
										type="date"
										name="validThrough"
										defaultValue={editing?.validThrough}
										required
										min={new Intl.DateTimeFormat("sv-SE", {
											timeZone: "Asia/Kolkata",
										}).format(new Date())}
									/>
								</label>
								<fieldset>
									<legend>Course features for approval</legend>
									{Object.entries(claims).map(([key, label]) => (
										<label key={key}>
											<input
												type="checkbox"
												name="claims"
												value={key}
												defaultChecked={editing?.claims.some((v) => v === key)}
											/>
											{label}
										</label>
									))}
								</fieldset>
								<button disabled={busy} type="submit">
									{editing ? "Save revision" : "Save draft"}
								</button>
								{editing && (
									<button
										className="quiet"
										type="button"
										disabled={busy}
										onClick={() => setEditing(undefined)}
									>
										Cancel revision
									</button>
								)}
							</form>
						)}
					</article>
					<div>
						<h2>Courses ({data.courses.length})</h2>
						{!data.courses.length && (
							<p>No courses yet. Save a draft to preview it here.</p>
						)}
						{data.courses.map((c) => (
							<article key={c.id}>
								<small>
									{c.status} · Revision {c.revision}
								</small>
								<h3>{c.title}</h3>
								<p>
									{c.code} · {c.branch}
								</p>
								<p>{c.description}</p>
								<p>
									{c.durationHours} hours · {c.mode} · {c.language}
								</p>
								<p>Prerequisites: {c.prerequisites}</p>
								<b>{currency.format(Number(c.pricePaise) / 100)}</b>
								<p>
									{c.feeTerms} · Valid through {c.validThrough} IST
								</p>
								<p>Cancellation and refund policy: {c.refundPolicy}</p>
								{c.claims.length > 0 && (
									<p>
										{c.status === "Published" ? "Approved" : "Proposed"}{" "}
										features: {c.claims.map((key) => claims[key]).join(", ")}
									</p>
								)}
								{c.currentRevision && c.currentRevision !== c.revision && (
									<p>
										Still published: revision {c.currentRevision} ·{" "}
										{currency.format(Number(c.currentFee) / 100)}
									</p>
								)}
								<button
									type="button"
									className="quiet"
									disabled={busy || !!editing}
									onClick={() => {
										setEditing(c);
										setMessage("");
										setError("");
										requestAnimationFrame(() =>
											document
												.querySelector<HTMLInputElement>('input[name="title"]')
												?.focus(),
										);
									}}
								>
									Edit as new revision
								</button>
								{c.status === "Draft" && (
									<button
										type="button"
										disabled={busy || !!editing}
										onClick={() =>
											submit(`${endpoint}/${c.id}/publish`, {}, c.version)
										}
									>
										Approve and publish
									</button>
								)}
								<h4>Batch schedule · IST</h4>
								{!c.batches.length && <p>No batches scheduled.</p>}
								{c.batches.map((b) => (
									<p key={b.id}>
										{ist.format(new Date(b.start))} –{" "}
										{ist.format(new Date(b.end))}
										<br />
										{b.capacity} seats · {b.mode} · Revision {b.revision}
									</p>
								))}
								{c.status === "Published" && !editing && (
									<details>
										<summary>Schedule batch</summary>
										<form
											onSubmit={(e) => {
												e.preventDefault();
												const values = new FormData(e.currentTarget);
												submit(
													`${endpoint}/${c.id}/batches`,
													{
														start: values.get("start"),
														end: values.get("end"),
														capacity: Number(values.get("capacity")),
													},
													c.version,
													e.currentTarget,
												);
											}}
										>
											<p>
												Start during this revision’s validity. Capacity is the
												total seat limit, not availability.
											</p>
											<label>
												Starts (IST)
												<input type="datetime-local" name="start" required />
											</label>
											<label>
												Ends (IST)
												<input type="datetime-local" name="end" required />
											</label>
											<label>
												Seat capacity
												<input
													type="number"
													name="capacity"
													required
													min="1"
													max="2147483647"
												/>
											</label>
											<button disabled={busy} type="submit">
												Save batch
											</button>
										</form>
									</details>
								)}
							</article>
						))}
					</div>
				</div>
			)}
		</section>
	);
}
