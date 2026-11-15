/**
 * Loads a reader's code, fetched on demand: null when it does not arrive (offline, or a deploy took
 * the old file away), so the preview says the reader did not load instead of blaming the file.
 */
export async function importReader<T>(load: () => Promise<T>): Promise<T | null> {
	try {
		return await load();
	} catch {
		// The reason is the network or a stale chunk either way; the preview's message covers both.
		return null;
	}
}
