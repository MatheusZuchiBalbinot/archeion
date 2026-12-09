import { PROTOCOL } from '@/constants/archeion';

const NAVIGABLE_PROTOCOLS: ReadonlySet<string> = new Set([PROTOCOL.http, PROTOCOL.https]);

/** Never `javascript:` or `data:`. */
export function isHttpUrl(value: string): boolean {
	try {
		return NAVIGABLE_PROTOCOLS.has(new URL(value).protocol);
	} catch {
		return false;
	}
}
