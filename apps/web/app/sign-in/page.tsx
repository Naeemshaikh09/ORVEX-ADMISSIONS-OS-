export default function SignIn() {
	return (
		<section className="catalogue">
			<small>STAFF ACCESS</small>
			<h1>Sign in to your institute</h1>
			<p>Use your local Keycloak account to open the admissions workspace.</p>
			<a href="/api/v1/auth/login">Continue to sign in →</a>
			<details>
				<summary>Accept an invitation</summary>
				<form method="post" action="/api/v1/auth/login">
					<label>
						Invitation code
						<input
							name="code"
							required
							type="password"
							autoComplete="off"
							minLength={43}
							maxLength={43}
						/>
					</label>
					<button type="submit">Verify invited account</button>
				</form>
			</details>
			<footer>Fictional records only · Live messaging and payments off</footer>
		</section>
	);
}
