const NAVIGABLE_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:']);

/**
 * Whether the browser may be sent to `value`: an absolute http(s) URL, never `javascript:` or `data:`.
 */
export function isHttpUrl(value: string): boolean {
	try {
		return NAVIGABLE_PROTOCOLS.has(new URL(value).protocol);
	} catch {
		// Not a URL at all: not navigable.
		return false;
	}
}
