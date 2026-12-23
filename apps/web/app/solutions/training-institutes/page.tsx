import { PublicNav, Legal } from "../../public-nav";
export const metadata = { title: "Training institutes · ORVEX" };
export default function Page() {
	return (
		<section className="workspace public">
			<PublicNav />
			<small>TRAINING INSTITUTES</small>
			<h1>A shared admissions desk for adult training</h1>
			<article>
				<h2>For independent institutes</h2>
				<p>
					This preview is designed for adult IT and professional skills
					programmes with a maintained course catalogue and an owner responsible
					for approvals.
				</p>
			</article>
			<article>
				<h2>For owners</h2>
				<p>
					Set branch hours in IST, publish fees in rupees and review overdue
					enquiries across branches. Batch capacity is a limit, not a promise of
					availability.
				</p>
			</article>
			<article>
				<h2>For counsellors</h2>
				<p>
					Review assigned tasks, log a reason for postponing work and schedule
					the next step. Existing spreadsheets can stay in place; this preview
					has no bulk import.
				</p>
			</article>
			<a className="cta" href="/demo">
				Explore the demo →
			</a>
			<Legal />
		</section>
	);
}
