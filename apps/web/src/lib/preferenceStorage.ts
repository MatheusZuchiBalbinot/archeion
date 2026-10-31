/**
 * A browser preference (never a token or anything sensitive), or null when there is none or the
 * storage is blocked (private mode, a policy): the caller then starts from its default. What comes
 * back is the person's to edit, so the caller checks it before use.
 */
export function readPreference(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

// Keeps a preference; with blocked storage the choice lasts until the page closes.
export function writePreference(key: string, value: string): void {
	try {
		localStorage.setItem(key, value);
	} catch {
		// Nothing to do: the choice still holds in memory for this visit.
	}
}
