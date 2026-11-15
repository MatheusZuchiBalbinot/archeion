import type { StorageKey } from '../../domain/nodes/storageKey';

// The link that matters is the app's; the storage URL is disposable.
export const DOWNLOAD_URL_TTL_SECONDS = 5 * 60;

/**
 * An object in storage and how its download presents it. A file of the drive is one as it is; a
 * version, a thumbnail or an export brings its own key under a name of its choosing.
 */
export type DownloadObject = {
	readonly storageKey: StorageKey;
	// The attachment name the browser saves it under.
	readonly name: string;
	readonly contentType: string;
};

export type SignedDownload = {
	readonly url: string;
	readonly expiresAt: Date;
};

/**
 * Short-lived download URLs: a presigned storage URL locally, a CloudFront signed URL in
 * production. The URL sets the attachment name and the content type itself.
 */
export interface DownloadUrlSigner {
	sign(object: DownloadObject, expiresInSeconds: number): Promise<SignedDownload>;
}
