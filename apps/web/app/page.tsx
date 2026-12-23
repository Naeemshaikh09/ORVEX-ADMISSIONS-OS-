import { PublicNav, Legal } from "./public-nav";
export default function Home() {
	return (
		<section className="workspace public">
			<PublicNav />
			<div className="panels">
				<div>
					<small>FOR ADULT TRAINING INSTITUTES</small>
					<h1>Every admission enquiry gets a verified next step.</h1>
					<p>
						Publish course fees, capture enquiries and give each follow-up a
						counsellor and a due time.
					</p>
					<a className="cta" href="/enquire">
						Try the enquiry demo →
					</a>
				</div>
				<article id="workflow">
					<small>NORTHSTAR SKILLS LAB · FICTIONAL DEMO</small>
					<h2>From course to counsellor</h2>
					<ol>
						<li>Owner reviews and publishes course details.</li>
						<li>An adult learner requests staff review.</li>
						<li>
							A counsellor records the outcome and schedules the next action.
						</li>
					</ol>
					<p>
						Publish a course in the local workspace before trying the enquiry
						form.
					</p>
				</article>
			</div>
			<div id="privacy">
				<b>Local preview only</b>
				<p>
					Use fictional details only. The demo stores enquiries locally. Staff
					access depends on membership and assignment. Live messaging and
					payments are off.
				</p>
			</div>
			<Legal />
		</section>
	);
}
