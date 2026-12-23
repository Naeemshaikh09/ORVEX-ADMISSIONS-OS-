import { test, expect } from "vitest";
import { setupApi } from "./openapi.js";
import { pipelineResponse } from "./responses.js";

type Operation = {
	operationId: string;
	security?: unknown[];
	responses: Record<string, unknown>;
};
const paths: Record<
	string,
	{ get?: Operation; post?: Operation; parameters?: { name: string }[] }
> = setupApi.paths;
test("all 38 implemented operations have unique IDs and matching path parameters", () => {
	const ids = new Set<string>();
	for (const [path, item] of Object.entries(paths)) {
		const params = Array.from(path.matchAll(/\{(\w+)\}/g), (match) => match[1]);
		expect(item.parameters?.map((p) => p.name) ?? []).toEqual(params);
		for (const operation of [item.get, item.post]) {
			if (!operation) continue;
			expect(ids.has(operation.operationId)).toBe(false);
			ids.add(operation.operationId);
			expect(operation.responses["429"]).toEqual({
				$ref: "#/components/responses/Problem",
			});
			if (path.startsWith("/orgs/")) expect(operation.security).toBeUndefined();
		}
	}
	expect(ids.size).toBe(38);
	expect(setupApi.security).toEqual([{ session: [] }]);
});
test("widget is isolated from staff cookies and public form has no staff requirement", () => {
	for (const name of [
		"sessions",
		"enquiries",
		"withdraw",
		"privacy-requests",
	]) {
		const route = paths[`/public/widget/${name}`];
		expect(route?.post?.security).toEqual(
			name === "sessions" ? [] : [{ visitor: [] }],
		);
	}
	expect(paths["/public/pilot-requests"]?.post?.security).toEqual([]);
	expect(setupApi.paths["/public/widget/enquiries"].servers[0]?.url).toBe(
		"http://127.0.0.1:3100/api/v1",
	);
});
test("staff response contract rejects leaked storage fields", () => {
	const data = { nextCursor: null, staff: [], courses: [], leads: [] };
	expect(pipelineResponse.safeParse(data).success).toBe(true);
	expect(
		pipelineResponse.safeParse({ ...data, encrypted_value: "unexpected" })
			.success,
	).toBe(false);
});
