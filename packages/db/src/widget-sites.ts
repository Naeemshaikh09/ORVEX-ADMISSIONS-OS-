// Server-only fixture registry. Neither a URL slug nor an iframe message sets tenant scope.
export const sites = {
	northstar: {
		slug: "northstar",
		subject: "northstar-site",
		branch: "aaaaaaaa-1111-4111-8111-111111111111",
		origin: "http://127.0.0.1:3000",
		name: "Northstar Skills Lab",
	},
	vertex: {
		slug: "vertex",
		subject: "vertex-site",
		branch: "bbbbbbbb-1111-4111-8111-111111111111",
		origin: "http://127.0.0.1:3200",
		name: "Vertex Career Studio",
	},
} as const;
export type Site = (typeof sites)[keyof typeof sites];
