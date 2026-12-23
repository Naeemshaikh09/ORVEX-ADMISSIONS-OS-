"use client";
import { useState, useEffect } from "react";
import Dashboard from "./dashboard";
import type { operations } from "../../../../../../spec/client";
type Session =
	operations["session"]["responses"][200]["content"]["application/json"];
export default function Overview() {
	const [session, setSession] = useState<Session>();
	const [error, setError] = useState("");
	useEffect(() => {
		const controller = new AbortController();
		const refresh = (e: PageTransitionEvent) => {
			if (e.persisted) location.reload();
		};
		window.addEventListener("pageshow", refresh);
		fetch("/api/v1/auth/session", {
			cache: "no-store",
			signal: controller.signal,
		})
			.then(async (response) => {
				if (response.status === 401) return location.replace("/sign-in");
				if (!response.ok) throw Error();
				setSession(await response.json());
			})
			.catch(() => {
				if (!controller.signal.aborted)
					setError("Cannot load this workspace. Sign in again.");
			});
		return () => {
			controller.abort();
			window.removeEventListener("pageshow", refresh);
		};
	}, []);
	async function logout() {
		if (!session) return;
		try {
			const response = await fetch("/api/v1/auth/logout", {
				method: "POST",
				headers: { "X-CSRF-Token": session.csrf },
			});
			if (!response.ok && response.status !== 401) throw Error();
			setSession(undefined);
			location.replace("/sign-in");
		} catch {
			setError("Sign-out failed. Check your connection and retry.");
		}
	}
	return (
		<section className="workspace">
			{session ? (
				<>
					<small>OVERVIEW · {session.role}</small>
					<h1>{session.name}</h1>
					{session.role === "OWNER" && <Dashboard csrf={session.csrf} />}
					{session.role === "COUNSELLOR" && (
						<p>
							<a href="/app/northstar/tasks">My tasks</a>
							{" · "}
							<a href="/app/northstar/inbox">Inbox</a>
						</p>
					)}
					<button className="quiet" type="button" onClick={logout}>
						Sign out of ORVEX
					</button>
				</>
			) : error ? (
				<a href="/sign-in">Sign in</a>
			) : (
				<p>Checking access…</p>
			)}
			{error && <p role="alert">{error}</p>}
		</section>
	);
}
