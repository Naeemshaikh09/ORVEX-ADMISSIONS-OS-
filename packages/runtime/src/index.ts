import { trace, SpanStatusCode } from "@opentelemetry/api";
import { z } from "zod";

const disabled = z.literal("false").default("false");
const config = z.object({
	NODE_ENV: z.enum(["development", "test"]),
	AGENT_MODE_DEFAULT: z.literal("OFF").default("OFF"),
	LLM_PROVIDER: z.literal("mock").default("mock"),
	FEATURE_WHATSAPP_LIVE: disabled,
	FEATURE_BILLING_LIVE: disabled,
	FEATURE_CALENDAR_LIVE: disabled,
});
export function localConfig(input: NodeJS.ProcessEnv) {
	const result = config.safeParse(input);
	if (!result.success) throw new Error("Invalid local environment");
	return result.data;
}

const event = z.object({
	service: z.enum(["api", "worker"]),
	operation: z.enum(["startup", "readiness"]),
	outcome: z.enum(["ok", "error"]),
	requestId: z.uuid(),
});
export function logLine(input: z.input<typeof event>) {
	const parsed = event.safeParse(input);
	return JSON.stringify(
		parsed.success ? parsed.data : { outcome: "invalid_event" },
	);
}

export function traced<T>(
	operation: z.input<typeof event>["operation"],
	work: () => Promise<T>,
) {
	return trace.getTracer("orvex").startActiveSpan(operation, async (span) => {
		try {
			return await work();
		} catch (error) {
			span.setStatus({ code: SpanStatusCode.ERROR });
			throw error;
		} finally {
			span.end();
		}
	});
}
