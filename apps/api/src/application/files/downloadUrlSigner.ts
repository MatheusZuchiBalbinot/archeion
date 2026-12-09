import type { StorageKey } from '../../domain/nodes/storageKey';

// The link that matters is the app's; the storage URL is disposable.
export const DOWNLOAD_URL_TTL_SECONDS = 5 * 60;

/** A version, a thumbnail or an export brings its own key under a name of its choosing. */
export type DownloadObject = {
	readonly storageKey: StorageKey;
	readonly name: string;
	readonly contentType: string;
};

export type SignedDownload = {
	readonly url: string;
	readonly expiresAt: Date;
};

/**
 * A presigned storage URL locally, a CloudFront signed URL in production. The URL sets the attachment name and the
 * content type itself.
 */
export interface DownloadUrlSigner {
	sign(object: DownloadObject, expiresInSeconds: number): Promise<SignedDownload>;
}
