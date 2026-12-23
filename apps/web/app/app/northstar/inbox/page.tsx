"use client";
import { useEffect, useState, useRef } from "react";
import { WorkspaceNav } from "../../../workspace-nav";
import type { operations } from "../../../../../../spec/client";
type Threads =
	operations["inbox"]["responses"][200]["content"]["application/json"];
type Action =
	operations["changeConversation"]["requestBody"]["content"]["application/json"];
const endpoint = "/api/v1/orgs/northstar/conversations";
const fmt = new Intl.DateTimeFormat("en-IN", {
	day: "numeric",
	month: "short",
	hour: "2-digit",
	minute: "2-digit",
	timeZone: "Asia/Kolkata",
});
const labels = {
	NOTE: "Internal note",
	INBOUND: "Web enquiry",
	REPLY: "Staff reply · posted locally",
	TAKEOVER: "Control",
	RELEASE: "Control",
};
async function request(url: string, options: RequestInit = {}) {
	const res = await fetch(url, { ...options, cache: "no-store" });
	if (res.status === 401) {
		location.replace("/sign-in");
		throw Error("Sign in required");
	}
	const data = await res.json();
	if (!res.ok) throw Error(data.title ?? "Could not load inbox.");
	return data;
}
export default function Inbox() {
	const [items, setItems] = useState<Threads>();
	const [selected, setSelected] = useState("");
	const [owner, setOwner] = useState(false);
	const [csrf, setCsrf] = useState("");
	const [error, setError] = useState("");
	const [notice, setNotice] = useState("");
	const [busy, setBusy] = useState(false);
	const [revision, refresh] = useState(0);
	const [note, setNote] = useState("");
	const [reply, setReply] = useState("");
	const [live, setLive] = useState(false);
	useEffect(() => {
		if (!("EventSource" in window)) return;
		const events = new EventSource("/api/v1/orgs/northstar/events");
		events.onopen = () => setLive(true);
		events.addEventListener("inbox", () => refresh((n) => n + 1));
		events.onerror = () => {
			setLive(false);
			refresh((n) => n + 1);
		};
		return () => events.close();
	}, []);
	const pending = useRef({ payload: "", key: "" });
	const active =
		items?.find((i) => i.id === selected) ??
		(!selected ? items?.[0] : undefined);
	useEffect(() => {
		const controller = new AbortController();
		const opts = { signal: controller.signal };
		let timer: ReturnType<typeof setTimeout>;
		async function load() {
			try {
				const [threads, session] = await Promise.all([
					request(endpoint, opts),
					request("/api/v1/auth/session", opts),
				]);
				if (controller.signal.aborted) return;
				setItems(threads);
				setSelected((current) => current || threads[0]?.id || "");
				setOwner(session.role === "OWNER");
				setCsrf(session.csrf);
				setError("");
			} catch (err) {
				if (!controller.signal.aborted) {
					setItems(undefined);
					setError(err instanceof Error ? err.message : "Refresh inbox.");
				}
			}
			if (!controller.signal.aborted) timer = setTimeout(load, 15000);
		}
		if (revision >= 0 && !busy) load();
		const restore = (e: PageTransitionEvent) => {
			if (e.persisted) location.reload();
		};
		window.addEventListener("pageshow", restore);
		return () => {
			controller.abort();
			clearTimeout(timer);
			window.removeEventListener("pageshow", restore);
		};
	}, [revision, busy]);
	async function send(command: Action) {
		if (!active || busy) return;
		const payload = JSON.stringify([active.id, active.version, command]);
		if (pending.current.payload !== payload)
			pending.current = { payload, key: crypto.randomUUID() };
		setBusy(true);
		setNotice("");
		try {
			await request(`${endpoint}/${active.id}`, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"X-CSRF-Token": csrf,
					"If-Match": `"${active.version}"`,
					"Idempotency-Key": pending.current.key,
				},
				body: JSON.stringify(command),
			});
			if (command.action === "NOTE") setNote("");
			if (command.action === "REPLY") setReply("");
			setNotice(
				command.action === "READ"
					? "Marked as read."
					: command.action === "DRAFT"
						? "Private draft saved."
						: command.action === "DISCARD"
							? "Saved draft removed."
							: command.action === "NOTE"
								? "Internal note saved."
								: command.action === "REPLY"
									? "Posted to web session. Delivery not confirmed."
									: "Control updated.",
			);
		} catch (err) {
			setNotice(
				err instanceof Error ? err.message : "Check history before retrying.",
			);
		} finally {
			setBusy(false);
		}
	}
	return (
		<section className="workspace inbox">
			<WorkspaceNav current="inbox" owner={owner} />
			<h1>Inbox</h1>
			<p>
				{live ? "Live updates" : "Polling for updates"}
				{items &&
					` · ${items.reduce((n, t) => n + t.unread, 0)} unread in this list`}
			</p>
			<p>Web enquiries · Latest 50 · IST · Automation off</p>
			<button
				type="button"
				className="quiet"
				disabled={busy}
				onClick={() => refresh((n) => n + 1)}
			>
				Refresh inbox
			</button>
			<output>{notice}</output>
			{error && <p role="alert">{error}</p>}
			{!items && !error && <p>Loading conversations…</p>}
			{items?.length === 0 && <p>No web enquiries yet.</p>}
			{items && items.length > 0 && (
				<div className="panels">
					<article>
						<h2>Conversations</h2>
						{items.map((t) => (
							<button
								type="button"
								key={t.id}
								aria-pressed={active?.id === t.id}
								disabled={busy}
								onClick={() => {
									if (t.id !== selected) {
										setSelected(t.id);
										setNote("");
										setReply("");
										setNotice("");
									}
								}}
							>
								{t.course} · {t.branch}
								{t.unread > 0 && <b> · {t.unread} unread</b>}
								<br />
								{t.assigned} ·{" "}
								{t.entries[0]
									? fmt.format(new Date(t.entries[0].at))
									: "Time unavailable"}{" "}
								· {t.id.slice(0, 6)}
							</button>
						))}
					</article>
					{active ? (
						<article>
							<h2>{active.course}</h2>
							{active.unread > 0 && (
								<button
									className="quiet"
									type="button"
									disabled={busy}
									onClick={() =>
										send({
											action: "READ",
											epoch: active.epoch,
											personalVersion: active.personalVersion,
										})
									}
								>
									Mark as read
								</button>
							)}
							<p>
								{active.branch} · {active.assigned}
							</p>
							<p>
								{active.control === "MINE"
									? "You have control"
									: active.control === "OTHER"
										? "Another staff member has control"
										: "Manual queue"}
							</p>
							{active.control === "OFF" ? (
								<button
									type="button"
									disabled={busy}
									onClick={() =>
										send({ action: "TAKEOVER", epoch: active.epoch })
									}
								>
									Take over
								</button>
							) : (
								(owner || active.control === "MINE") && (
									<button
										type="button"
										disabled={busy}
										onClick={() =>
											send({ action: "RELEASE", epoch: active.epoch })
										}
									>
										Release to manual queue
									</button>
								)
							)}
							<ol>
								{active.entries.map((e) => (
									<li key={e.version} data-kind={e.kind}>
										<b>{labels[e.kind]}</b> · {fmt.format(new Date(e.at))}
										<p>{e.text}</p>
									</li>
								))}
							</ol>
							{active.draft && (
								<details>
									<summary>Your saved draft</summary>
									<p>{active.draft}</p>
									{active.canReply && active.control === "MINE" && (
										<button
											type="button"
											disabled={busy}
											onClick={() => setReply(active.draft ?? "")}
										>
											Load draft into reply
										</button>
									)}
									<button
										type="button"
										className="quiet"
										disabled={busy}
										onClick={() =>
											send({
												action: "DISCARD",
												epoch: active.epoch,
												personalVersion: active.personalVersion,
											})
										}
									>
										Discard saved draft
									</button>
								</details>
							)}
							{!active.canReply ? (
								<p>
									Replies blocked: session expired, permission withdrawn or
									enquiry closed.
								</p>
							) : active.control !== "MINE" ? (
								<p>Take control before replying.</p>
							) : (
								<form
									onSubmit={(e) => {
										e.preventDefault();
										send({ action: "REPLY", epoch: active.epoch, text: reply });
									}}
								>
									<label>
										Web reply
										<textarea
											value={reply}
											required
											maxLength={2000}
											onChange={(e) => setReply(e.target.value)}
										/>
									</label>
									<button disabled={busy || !reply.trim()} type="submit">
										Post web reply
									</button>
									<button
										type="button"
										className="quiet"
										disabled={busy || !reply.trim()}
										onClick={() =>
											send({
												action: "DRAFT",
												epoch: active.epoch,
												personalVersion: active.personalVersion,
												text: reply,
											})
										}
									>
										Save private draft
									</button>
								</form>
							)}
							<form
								onSubmit={(e) => {
									e.preventDefault();
									send({ action: "NOTE", epoch: active.epoch, text: note });
								}}
							>
								<label>
									Internal note · staff only
									<textarea
										value={note}
										required
										maxLength={2000}
										onChange={(e) => setNote(e.target.value)}
									/>
								</label>
								<button disabled={busy || !note.trim()} type="submit">
									Save internal note
								</button>
							</form>
						</article>
					) : (
						<p>Select a conversation to continue.</p>
					)}
				</div>
			)}
		</section>
	);
}
