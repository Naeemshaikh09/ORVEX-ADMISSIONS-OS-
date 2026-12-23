"use client";
import { useRef, useState, type FormEvent } from "react";
import { PublicNav, Legal } from "../public-nav";
export default function Contact() {
	const [busy, setBusy] = useState(false);
	const [reference, setReference] = useState("");
	const [error, setError] = useState("");
	const retry = useRef({ body: "", key: "" });
	async function submit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		if (busy) return;
		const form = e.currentTarget;
		const fields = Object.fromEntries(new FormData(form));
		const body = JSON.stringify({
			...fields,
			consent: fields.consent === "on",
			notice: "pilot-demo-v1",
		});
		if (retry.current.body !== body)
			retry.current = { body, key: crypto.randomUUID() };
		setBusy(true);
		setError("");
		try {
			const response = await fetch("/api/v1/public/pilot-requests", {
				method: "POST",
				credentials: "omit",
				headers: {
					"Content-Type": "application/json",
					"Idempotency-Key": retry.current.key,
				},
				body,
			});
			const result = await response.json();
			if (!response.ok) throw Error(result.title ?? "Request not confirmed");
			setReference(result.reference);
		} catch (err) {
			setError(
				err instanceof Error ? err.message : "Unable to confirm. Retry.",
			);
		} finally {
			setBusy(false);
		}
	}
	return (
		<section className="workspace public catalogue">
			<PublicNav />
			<small>LOCAL SIMULATION</small>
			<h1>Request a pilot</h1>
			<p>
				Use fictional business details. This saves a local record only. No
				appointment, email or phone call will be made.
			</p>
			<output>{reference && `Saved locally. Reference: ${reference}`}</output>
			{!reference && (
				<form onSubmit={submit}>
					<label>
						Institute
						<input name="organization" minLength={2} maxLength={100} required />
					</label>
					<label>
						Contact name
						<input name="name" minLength={2} maxLength={80} required />
					</label>
					<label>
						Demo business email
						<input
							type="email"
							name="email"
							placeholder="owner@example.invalid"
							maxLength={150}
							required
						/>
					</label>
					<label>
						City
						<input name="city" minLength={2} maxLength={80} required />
					</label>
					<label>
						Current process
						<select name="process">
							<option>Spreadsheet</option>
							<option>CRM</option>
							<option>Paper records</option>
							<option>Other</option>
						</select>
					</label>
					<fieldset>
						<legend>Permission</legend>
						<label>
							<input type="checkbox" required name="consent" />I agree to local
							storage for this simulated request only.
						</label>
					</fieldset>
					{error && <p role="alert">{error}</p>}
					<button type="submit" disabled={busy}>
						Save demo request
					</button>
				</form>
			)}
			<Legal />
		</section>
	);
}
