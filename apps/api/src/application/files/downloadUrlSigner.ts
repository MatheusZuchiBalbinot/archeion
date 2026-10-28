import type { StoredFile } from '../../domain/nodes/node';

export type SignedDownload = {
	readonly url: string;
	readonly expiresAt: Date;
};

/**
 * Short-lived download URLs: a presigned storage URL locally, a CloudFront signed URL in
 * production (PLAN.md, Fase 8). The URL sets the attachment name and the content type itself.
 */
export interface DownloadUrlSigner {
	sign(file: StoredFile, expiresInSeconds: number): Promise<SignedDownload>;
}
