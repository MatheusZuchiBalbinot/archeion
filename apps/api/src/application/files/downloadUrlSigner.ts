import type { StoredFile } from '../../domain/nodes/node';

// The link that matters is the app's; the storage URL is disposable.
export const DOWNLOAD_URL_TTL_SECONDS = 5 * 60;

export type SignedDownload = {
	readonly url: string;
	readonly expiresAt: Date;
};

/**
 * Short-lived download URLs: a presigned storage URL locally, a CloudFront signed URL in
 * production. The URL sets the attachment name and the content type itself.
 */
export interface DownloadUrlSigner {
	sign(file: StoredFile, expiresInSeconds: number): Promise<SignedDownload>;
}
