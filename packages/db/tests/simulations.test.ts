import { expect, test } from "vitest";
import { simulate } from "../src/simulations.js";
test("duplicate and late updates cannot regress delivery", () => {
	expect(simulate("duplicate")).toBe("DELIVERED");
	expect(simulate("delivery")).toBe("DELIVERED");
});
test("indeterminate and disabled channels never show delivery", () => {
	expect(simulate("timeout")).toBe("UNKNOWN");
	expect(simulate("disabled")).toBe("BLOCKED");
});
