import { PublicNav, Legal } from "../public-nav";
export const metadata = { title: "Privacy · ORVEX" };
export default function Page() {
	return (
		<section className="workspace public">
			<PublicNav />
			<small>PRIVACY</small>
			<h1>Local demo privacy notice</h1>
			<article>
				<h2>Fictional details only</h2>
				<p>
					The demo stores staff membership, course enquiries, follow-up tasks
					and audit records in local PostgreSQL. Pilot requests use separate
					encrypted records. Do not enter real learner information.
				</p>
			</article>
			<article>
				<h2>Permission and retention</h2>
				<p>
					Web service permission expires with the ten-minute visitor session.
					Withdrawing ends that permission, not the enquiry record. Local
					records remain until the operator removes the demo data.
				</p>
			</article>
			<article>
				<h2>Not a live privacy policy</h2>
				<p>
					No marketing or external delivery is enabled. Production retention
					schedules, grievance contacts, rights handling and processor
					agreements require review before launch.
				</p>
			</article>
			<a className="cta" href="/demo">
				Explore the demo →
			</a>
			<Legal />
		</section>
	);
}
