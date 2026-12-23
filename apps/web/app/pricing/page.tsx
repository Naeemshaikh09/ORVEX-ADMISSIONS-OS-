import { PublicNav, Legal } from "../public-nav";
export const metadata = { title: "Pricing · ORVEX" };
export default function Page() {
	return (
		<section className="workspace public">
			<PublicNav />
			<small>PRICING</small>
			<h1>Pilot pricing is not final</h1>
			<article>
				<h2>Growth pilot · proposed scope</h2>
				<p>
					One branch, a small admissions team and a limited course catalogue.
					Agree on the trial window, supported workflows and service hours
					before starting.
				</p>
			</article>
			<article>
				<h2>What a quote should cover</h2>
				<p>
					Software, applicable taxes and setup support should be listed
					separately from any messaging, model or provider usage. Confirm usage
					limits and overage handling in writing.
				</p>
			</article>
			<article>
				<h2>Before committing</h2>
				<p>
					No paid plan or checkout is enabled here. Confirm cancellation, export
					and removal terms with the institute before any commercial use.
				</p>
			</article>
			<a className="cta" href="/contact">
				Try a pilot request →
			</a>
			<Legal />
		</section>
	);
}
