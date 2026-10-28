import { GetObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import type { DownloadUrlSigner, SignedDownload } from '../../application/files/downloadUrlSigner';
import { attachmentDisposition } from '../../domain/files/contentDisposition';
import type { StoredFile } from '../../domain/nodes/node';
import { publishedKey } from './s3FileStorage';

const MILLISECONDS_PER_SECOND = 1000;

/**
 * Presigned GETs straight from the bucket, for local development and the tests. Production signs
 * CloudFront URLs instead (PLAN.md, Fase 8), and only objects/ is ever signed.
 */
export function createS3DownloadUrlSigner(client: S3Client, bucket: string): DownloadUrlSigner {
	return { sign };

	async function sign(file: StoredFile, expiresInSeconds: number): Promise<SignedDownload> {
		const command = new GetObjectCommand({
			Bucket: bucket,
			Key: publishedKey(file.storageKey),
			ResponseContentDisposition: attachmentDisposition(file.name),
			ResponseContentType: file.contentType,
		});
		const url = await getSignedUrl(client, command, { expiresIn: expiresInSeconds });
		const expiresAt = new Date(Date.now() + expiresInSeconds * MILLISECONDS_PER_SECOND);

		return { url, expiresAt };
	}
}
