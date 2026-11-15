// The only links a preview follows: web pages and e-mail. Anything else (`javascript:`, `data:`,
// `file:`) could run code or reach the machine, so it stays text.
const SAFE_URL = /^(https?:|mailto:)/i;
const WEB_URL = /^https?:/i;

export function isSafeLink(href: string): boolean {
	return SAFE_URL.test(href.trim());
}

// A web link's destination, as the page shows it: the host. Null for an e-mail link (the address is
// the destination) and for an address that does not parse.
export function webHostOf(href: string): string | null {
	if (!WEB_URL.test(href.trim())) {
		return null;
	}

	return URL.parse(href)?.host ?? null;
}
