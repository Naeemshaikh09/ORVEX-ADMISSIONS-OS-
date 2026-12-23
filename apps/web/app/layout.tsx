import type { ReactNode } from "react";
import "./styles.css";
export const metadata = {
	title: "ORVEX · Admissions",
	robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: ReactNode }) {
	return (
		<html lang="en-IN">
			<body>
				<a className="skip" href="#content">
					Skip to main content
				</a>
				<header>
					<strong>ORVEX</strong> Admissions OS <span>Local demo</span>
				</header>
				<main id="content" tabIndex={-1}>
					{children}
				</main>
			</body>
		</html>
	);
}
