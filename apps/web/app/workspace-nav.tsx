"use client";
const links = [
	["overview", "Workspace overview"],
	["inbox", "Inbox"],
	["catalogue", "Course catalogue"],
	["leads", "Leads"],
	["calendar", "Calendar"],
	["tasks", "Tasks"],
	["setup", "Institute setup"],
	["privacy-requests", "Privacy requests"],
	["enquire", "Enquiry demo"],
] as const;
type Page = (typeof links)[number][0];
export function WorkspaceNav({
	current,
	owner,
}: {
	current: Page;
	owner: boolean;
}) {
	return (
		<nav aria-label="Workspace">
			{current === "overview" && (
				<>
					<a href="#summary">Overview</a>
					<a href="#simulator">Simulator</a>
					<a href="#history">Test history</a>
				</>
			)}
			{links.map(([key, title]) => {
				if (current === "overview" && key === "overview") return null;
				if (!owner && key !== "overview" && key !== "tasks" && key !== "inbox")
					return null;
				const href =
					key === "setup"
						? "/onboarding"
						: key === "enquire"
							? "/enquire"
							: `/app/northstar/${key}`;
				return (
					<a
						key={key}
						href={href}
						aria-current={current === key ? "page" : undefined}
					>
						{title}
					</a>
				);
			})}
		</nav>
	);
}
