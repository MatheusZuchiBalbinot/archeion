import type { DownloadObject, DownloadUrlSigner, SignedDownload } from '../../application/files/downloadUrlSigner';
import type { Clock } from '../../application/shared/clock';

// A page of photos signs 51 URLs, and each signature is a fair share of the request's CPU. Handing
// the same URL again for a minute leaves it at least four of its five minutes of life.
export const SIGNED_URL_REUSE_MS = 60_000;
// A few pages of photos for many people at once; past that, the oldest URL is signed again.
export const SIGNED_URL_CACHE_MAX_ENTRIES = 5000;

type CachedDownload = {
	readonly download: SignedDownload;
	readonly reusableUntil: number;
};

/**
 * Wraps a signer so the same object, under the same name, type and validity, gets the same URL
 * again for a short while. The expiry handed out is the URL's own, never the request's.
 */
export function createCachingDownloadUrlSigner(inner: DownloadUrlSigner, clock: Clock): DownloadUrlSigner {
	// A Map keeps insertion order: its first key is the oldest entry.
	const entries = new Map<string, CachedDownload>();

	return { sign };

	async function sign(object: DownloadObject, expiresInSeconds: number): Promise<SignedDownload> {
		const key = cacheKeyOf(object, expiresInSeconds);
		const now = clock().getTime();
		const cached = entries.get(key);
		const isReusable = cached !== undefined && cached.reusableUntil > now;

		if (isReusable) {
			return cached.download;
		}

		const download = await inner.sign(object, expiresInSeconds);

		remember(key, { download, reusableUntil: now + SIGNED_URL_REUSE_MS });

		return download;
	}

	function remember(key: string, entry: CachedDownload): void {
		entries.delete(key);

		if (entries.size >= SIGNED_URL_CACHE_MAX_ENTRIES) {
			const oldestKey = entries.keys().next().value;

			if (oldestKey !== undefined) {
				entries.delete(oldestKey);
			}
		}

		entries.set(key, entry);
	}
}

function cacheKeyOf(object: DownloadObject, expiresInSeconds: number): string {
	return JSON.stringify([object.storageKey, object.name, object.contentType, expiresInSeconds]);
}
