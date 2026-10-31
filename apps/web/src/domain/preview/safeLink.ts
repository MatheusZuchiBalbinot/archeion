// The only links a preview follows: web pages and e-mail. Anything else (`javascript:`, `data:`,
// `file:`) could run code or reach the machine, so it stays text.
const SAFE_URL = /^(https?:|mailto:)/i;

export function isSafeLink(href: string): boolean {
	return SAFE_URL.test(href.trim());
}
