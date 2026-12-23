import { PublicNav, Legal } from "../public-nav";
export const metadata = { title: "Security · ORVEX" };
export default function Page() {
	return (
		<section className="workspace public">
			<PublicNav />
			<small>SECURITY</small>
			<h1>Who can see an enquiry?</h1>
			<article>
				<h2>Access follows assignments</h2>
				<p>
					The server checks institute membership. Counsellors can work on their
					own branch assignments. Owners can see the institute pipeline and
					revoke counsellor access.
				</p>
			</article>
			<article>
				<h2>Contact details</h2>
				<p>
					The demo encrypts contact values and shows masked identifiers.
					PostgreSQL enforces tenant boundaries on CRM records. Pilot requests
					are stored separately from learner records.
				</p>
			</article>
			<article>
				<h2>Before a live pilot</h2>
				<p>
					This HTTP preview is for local fictional data. Production HTTPS, MFA,
					incident contacts, processor review and independent security checks
					remain outstanding. No certification is claimed.
				</p>
			</article>
			<a className="cta" href="/demo">
				Explore the demo →
			</a>
			<Legal />
		</section>
	);
}
