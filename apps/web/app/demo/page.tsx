import { PublicNav, Legal } from "../public-nav";
export const metadata = { title: "Demo · ORVEX" };
export default function Page() {
	return (
		<section className="workspace public">
			<PublicNav />
			<small>DEMO</small>
			<h1>Try a fictional enquiry</h1>
			<article>
				<h2>1. Publish a course</h2>
				<p>
					In a fresh demo, sign in as the owner. Set up branch hours, then
					create and publish a course in the catalogue.
				</p>
			</article>
			<article>
				<h2>2. Ask for staff review</h2>
				<p>
					Use the enquiry form with a fictional adult and an @example.invalid
					address. The form creates an internal review request, not a booking.
				</p>
			</article>
			<article>
				<h2>3. Check the task</h2>
				<p>
					Return to the staff workspace and open Tasks to review the enquiry. No
					WhatsApp or payment account is needed.
				</p>
			</article>
			<a className="cta" href="/enquire">
				Open enquiry form →
			</a>
			<Legal />
		</section>
	);
}
