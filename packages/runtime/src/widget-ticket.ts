import { randomBytes, createHmac, timingSafeEqual } from "node:crypto";
import { sites, type Site } from "../../db/src/widget-sites.js";

// Local single-process implementation. A restart invalidates outstanding tickets.
export function ticketStore(now = Date.now) {
	const secret = randomBytes(32);
	const pending = new Map<string, { site: Site; expires: number }>();
	function signature(site: Site, nonce: string, expires: number) {
		return createHmac("sha256", secret)
			.update(
				JSON.stringify([
					site.subject,
					site.origin,
					site.slug,
					site.branch,
					nonce,
					expires,
				]),
			)
			.digest("base64url");
	}
	return {
		issue(name: string, referer: string | undefined) {
			if (!Object.hasOwn(sites, name)) return null;
			const site = sites[name as keyof typeof sites];
			if (referer !== `${site.origin}/`) return null;
			const time = now();
			for (const [key, item] of pending)
				if (item.expires <= time) pending.delete(key);
			if (pending.size >= 1000) return null;
			const nonce = randomBytes(32).toString("base64url");
			const expires = time + 60000;
			pending.set(nonce, { site, expires });
			return { site, ticket: `${nonce}.${signature(site, nonce, expires)}` };
		},
		consume(ticket: string) {
			if (!/^[\w-]{43}\.[\w-]{43}$/.test(ticket)) return null;
			const nonce = ticket.slice(0, 43);
			const item = pending.get(nonce);
			if (!item || item.expires <= now()) return null;
			const expected = signature(item.site, nonce, item.expires);
			if (
				!timingSafeEqual(Buffer.from(expected), Buffer.from(ticket.slice(44)))
			)
				return null;
			pending.delete(nonce);
			return item.site;
		},
	};
}
