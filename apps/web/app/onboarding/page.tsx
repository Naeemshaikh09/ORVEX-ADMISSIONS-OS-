"use client";
import { WorkspaceNav } from "../workspace-nav";
import { useState, useEffect, useRef, type FormEvent } from "react";
import type { Setup } from "../../../../packages/runtime/src/setup";
const endpoint = "/api/v1/orgs/northstar/setup";
async function read(url: string, options: RequestInit = {}) {
	const response = await fetch(url, { cache: "no-store", ...options });
	if (response.status === 401) location.replace("/sign-in");
	const result = await response.json();
	if (!response.ok) throw Error(result.title ?? "Cannot load setup");
	return result;
}
function Hours({ branch }: { branch?: Setup["branches"][number] }) {
	return (
		<>
			<label>
				Opens (IST)
				<input
					type="time"
					name="opens"
					required
					defaultValue={branch?.opens ?? ""}
				/>
			</label>
			<label>
				Closes (IST)
				<input
					type="time"
					name="closes"
					required
					defaultValue={branch?.closes ?? ""}
				/>
			</label>
		</>
	);
}
export default function Onboarding() {
	const [setup, setSetup] = useState<Setup>();
	const [csrf, setCsrf] = useState("");
	const [error, setError] = useState("");
	const [message, setMessage] = useState("");
	const [busy, setBusy] = useState(false);
	const [code, setCode] = useState("");
	const retry = useRef({ payload: "", key: "" });
	useEffect(() => {
		const controller = new AbortController();
		const options = { signal: controller.signal };
		Promise.all([
			read(endpoint, options),
			read("/api/v1/auth/session", options),
		])
			.then(([data, user]) => {
				if (!controller.signal.aborted) {
					setSetup(data);
					setCsrf(user.csrf);
				}
			})
			.catch((e) => {
				if (!controller.signal.aborted) setError(e.message);
			});
		const restore = (event: PageTransitionEvent) => {
			if (event.persisted) location.reload();
		};
		window.addEventListener("pageshow", restore);
		return () => {
			controller.abort();
			window.removeEventListener("pageshow", restore);
		};
	}, []);
	async function submit(
		e: FormEvent<HTMLFormElement>,
		action: string,
		version?: number,
	) {
		e.preventDefault();
		if (busy || !setup) return;
		const form = e.currentTarget;
		const fields = Object.fromEntries(new FormData(form));
		if (action === "invite")
			version = setup.branches.find((b) => b.id === fields.id)?.version;
		const body = JSON.stringify({
			action,
			...fields,
			...(fields.confirmed ? { confirmed: true } : {}),
		});
		const payload = JSON.stringify([body, version]);
		if (retry.current.payload !== payload)
			retry.current = { key: crypto.randomUUID(), payload };
		setBusy(true);
		setMessage("");
		setError("");
		try {
			const saved = await read(endpoint, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"X-CSRF-Token": csrf,
					"Idempotency-Key": retry.current.key,
					...(version ? { "If-Match": `"${version}"` } : {}),
				},
				body,
			});
			retry.current = { key: "", payload: "" };
			if (action === "create") form.reset();
			if (action === "invite" || action === "revoke") setCode(saved.code ?? "");
			setMessage(
				action === "remove"
					? "Counsellor access revoked."
					: action === "archive"
						? "Branch archived."
						: action === "invite"
							? "Invitation created."
							: action === "revoke"
								? "Invitation revoked."
								: "Branch saved.",
			);
			setSetup(await read(endpoint));
		} catch (err) {
			setError(err instanceof Error ? err.message : "Retry this action.");
		} finally {
			setBusy(false);
		}
	}
	const accepted = setup?.invitations.some((i) => i.status === "Accepted");
	const pending = setup?.invitations.some((i) =>
		["Pending", "Expired"].includes(i.status),
	);
	return (
		<section className="workspace catalogue">
			<WorkspaceNav current="setup" owner={!!setup} />
			<h1>Institute setup</h1>
			<output>{message}</output>
			{error && (
				<p role="alert">
					{error}{" "}
					<button
						className="quiet"
						type="button"
						onClick={() => location.reload()}
					>
						Reload setup
					</button>
				</p>
			)}
			{!setup && !error && <p>Checking owner access…</p>}
			{setup && (
				<>
					<p>{setup.name} · Adult training only · Daily hours in IST</p>
					<div className="summary">
						<div>
							Branches<b>{setup.branches.length}</b>
						</div>
						<div>
							Hours configured
							<b>
								{setup.branches.filter((b) => b.opens && b.closes).length} of{" "}
								{setup.branches.length}
							</b>
						</div>
						<div>
							Published courses<b>{setup.published}</b>
						</div>
					</div>
					<div className="panels">
						<div>
							<article>
								<h2>Add branch</h2>
								<form onSubmit={(e) => submit(e, "create")}>
									<label>
										Branch name
										<input name="name" minLength={2} maxLength={80} required />
									</label>
									<label>
										City
										<input name="city" minLength={2} maxLength={80} required />
									</label>
									<Hours />
									<button disabled={busy} type="submit">
										Add branch
									</button>
								</form>
							</article>
							{setup.branches.map((b) => (
								<article key={b.id + b.version}>
									<h2>{b.name}</h2>
									<p>
										{b.city} ·{" "}
										{b.opens && b.closes
											? `${b.opens} – ${b.closes} IST`
											: "Hours not set"}
									</p>
									<details>
										<summary>Edit daily hours</summary>
										<form onSubmit={(e) => submit(e, "hours", b.version)}>
											<input type="hidden" name="id" value={b.id} />
											<Hours branch={b} />
											<button type="submit" disabled={busy}>
												Save hours
											</button>
										</form>
									</details>
									<details>
										<summary>Archive branch</summary>
										<p>
											Only unused branches can be archived. Records are
											retained.
										</p>
										<form onSubmit={(e) => submit(e, "archive", b.version)}>
											<input type="hidden" name="id" value={b.id} />
											<fieldset>
												<legend>Confirm archive</legend>
												<label>
													<input type="checkbox" name="confirmed" required />
													Archive {b.name}
												</label>
											</fieldset>
											<button type="submit" disabled={busy}>
												Confirm archive
											</button>
										</form>
									</details>
								</article>
							))}
							{setup.archived.length > 0 && (
								<article>
									<h2>Archived branches</h2>
									<p>{setup.archived.join(", ")}</p>
								</article>
							)}
						</div>
						<div>
							<article>
								<h2>Team invitations</h2>
								<p>Demo counsellor C · c@example.invalid</p>
								<p>
									{accepted
										? "This invitation was accepted. See Counsellors for current access."
										: "One local account is available to invite. Codes expire after 24 hours. No email is sent."}
								</p>
								{!accepted && !pending && setup.branches.length > 0 && (
									<form onSubmit={(e) => submit(e, "invite")}>
										<label>
											Assigned branch
											<select required name="id">
												{setup.branches.map((b) => (
													<option key={b.id} value={b.id}>
														{b.name}
													</option>
												))}
											</select>
										</label>
										<button type="submit" disabled={busy}>
											Create invitation
										</button>
									</form>
								)}
								{code && (
									<>
										<p>
											Use this code under Accept an invitation on the staff
											sign-in page. It will not be shown after reloading.
										</p>
										<label>
											Single-use code
											<input
												readOnly
												value={code}
												autoComplete="off"
												onFocus={(e) => e.target.select()}
											/>
										</label>
										<button
											type="button"
											className="quiet"
											onClick={() => setCode("")}
										>
											Hide code
										</button>
									</>
								)}
								{setup.invitations.map((i) => (
									<div key={i.id}>
										<p>
											{i.branch} · {i.status}
										</p>
										{["Pending", "Expired"].includes(i.status) && (
											<form onSubmit={(e) => submit(e, "revoke", i.version)}>
												<input name="id" value={i.id} type="hidden" />
												<p>Expires {i.expires} IST</p>
												<button type="submit" className="quiet" disabled={busy}>
													Revoke invitation
												</button>
											</form>
										)}
									</div>
								))}
							</article>
							<article>
								<h2>Counsellors</h2>
								{setup.team.map((member) => (
									<div key={member.id}>
										<h3>{member.label}</h3>
										<p>
											{member.branches} ·{" "}
											{member.status === "ACTIVE" ? "Active" : "Access revoked"}{" "}
											· {member.open} open enquiries
										</p>
										{member.status === "ACTIVE" && (
											<details>
												<summary>Revoke access for {member.label}</summary>
												<p>
													This removes access across the institute. Reassign any
													open enquiries in Leads. Reinstatement is not
													available in this demo.
												</p>
												<form
													onSubmit={(e) => submit(e, "remove", member.version)}
												>
													<input type="hidden" name="id" value={member.id} />
													<fieldset>
														<legend>Confirm removal</legend>
														<label>
															<input
																type="checkbox"
																name="confirmed"
																required
															/>
															Remove {member.label}
														</label>
													</fieldset>
													<button type="submit" disabled={busy}>
														Confirm revocation
													</button>
												</form>
											</details>
										)}
									</div>
								))}
							</article>
						</div>
					</div>
				</>
			)}
		</section>
	);
}
