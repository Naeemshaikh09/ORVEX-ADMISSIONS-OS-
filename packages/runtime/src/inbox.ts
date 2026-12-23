import { z } from "zod";
const epoch = z.number().int().positive();
const text = z
	.string()
	.trim()
	.min(1)
	.max(2000)
	.refine((s) => !s.includes("\0"));
export const visitorMessage = z.strictObject({ text, commandId: z.uuidv4() });
export function wantsStop(value: string) {
	return /(?:^|[^\p{L}\p{M}])(?:stop|unsubscribe|opt[ -]?out|do not contact|don['’]?t (?:contact|message)|band karo|mat bhejo|बंद करो|मत भेजो|नको पाठवू|पाठवू नका)(?:$|[^\p{L}\p{M}])/iu.test(
		value.normalize("NFKC").replace(/\s+/g, " "),
	);
}
const personalVersion = z.number().int().nonnegative();
export const threadAction = z.discriminatedUnion("action", [
	z.strictObject({ action: z.literal("READ"), epoch, personalVersion }),
	z.strictObject({ action: z.literal("DRAFT"), epoch, personalVersion, text }),
	z.strictObject({ action: z.literal("DISCARD"), epoch, personalVersion }),
	z.strictObject({ action: z.literal("TAKEOVER"), epoch }),
	z.strictObject({ action: z.literal("RELEASE"), epoch }),
	z.strictObject({ action: z.literal("NOTE"), epoch, text }),
	z.strictObject({ action: z.literal("REPLY"), epoch, text }),
]);
const entry = z.strictObject({
	version: z.number().int(),
	kind: z.enum(["INBOUND", "NOTE", "REPLY", "TAKEOVER", "RELEASE"]),
	text: z.string(),
	at: z.iso.datetime({ offset: true }),
});
export const inbox = z.array(
	z.strictObject({
		id: z.uuid(),
		version: z.number().int(),
		epoch,
		course: z.string(),
		branch: z.string(),
		assigned: z.string(),
		control: z.enum(["OFF", "MINE", "OTHER"]),
		canReply: z.boolean(),
		unread: z.number().int().nonnegative(),
		draft: z.string().nullable(),
		personalVersion,
		entries: z.array(entry),
	}),
);
export const visitorReplies = z.array(
	z.strictObject({
		author: z.enum(["Staff", "You"]),
		text: z.string(),
		at: z.iso.datetime({ offset: true }),
	}),
);
