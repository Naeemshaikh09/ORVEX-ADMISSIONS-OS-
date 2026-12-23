import { PublicNav, Legal } from "../public-nav";
export const metadata = { title: "Product · ORVEX" };
export default function Page() {
	return (
		<section className="workspace public">
			<PublicNav />
			<small>PRODUCT</small>
			<h1>From enquiry to follow-up</h1>
			<details open>
				<summary>Start with a published course</summary>
				<p>
					The owner checks the fee, tax wording, eligibility and cancellation
					terms. A new draft leaves the existing publication in place until
					approval.
				</p>
			</details>
			<details open>
				<summary>Give each enquiry a next step</summary>
				<p>
					Staff review repeat enquiries, assign a counsellor and record a due
					time. The owner can open overdue tasks directly from the dashboard.
				</p>
			</details>
			<details open>
				<summary>What stays with people</summary>
				<p>
					Staff confirm qualification and course claims. AI replies, a shared
					inbox, demo seat reservations and live payments are not available in
					this preview.
				</p>
			</details>
			<a className="cta" href="/demo">
				Explore the demo →
			</a>
			<Legal />
		</section>
	);
}
