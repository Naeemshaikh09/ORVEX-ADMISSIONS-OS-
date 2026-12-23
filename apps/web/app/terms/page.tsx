import { PublicNav, Legal } from "../public-nav";
export const metadata = { title: "Terms · ORVEX" };
export default function Page() {
	return (
		<section className="workspace public">
			<PublicNav />
			<small>TERMS</small>
			<h1>Local preview terms</h1>
			<article>
				<h2>For evaluation only</h2>
				<p>
					Use fictional adult scenarios only. Do not upload private records,
					payment details or identity documents. This demo is not an admissions
					offer or a paid service.
				</p>
			</article>
			<article>
				<h2>No external commitments</h2>
				<p>
					A demo request does not reserve a place or create an agreement. No
					placement, salary, refund or revenue outcome is promised.
				</p>
			</article>
			<article>
				<h2>Before commercial use</h2>
				<p>
					Pricing, support, cancellation, data handling and service terms must
					be separately agreed. This page has not been legally reviewed.
				</p>
			</article>
			<a className="cta" href="/demo">
				Explore the demo →
			</a>
			<Legal />
		</section>
	);
}
