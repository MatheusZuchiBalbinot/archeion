import type { ApiResult } from '@/api/client';

/**
 * A file's bytes, read from storage through its signed link, for the preview. Never throws. The
 * storage must allow a GET from the app's origin (CORS); when it does not, the browser refuses the
 * read and this answers a network error, which the preview shows as "could not open".
 */
export async function readFromStorage(url: string): Promise<ApiResult<Blob>> {
	try {
		// No cookies: the signed link is the whole authorization, and the storage is another origin.
		const response = await fetch(url, { credentials: 'omit' });

		if (!response.ok) {
			return { ok: false, error: 'storage_rejected' };
		}

		return { ok: true, data: await response.blob() };
	} catch {
		return { ok: false, error: 'network_error' };
	}
}
