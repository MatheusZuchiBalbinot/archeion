import {
	CopyObjectCommand,
	DeleteObjectCommand,
	DeleteObjectsCommand,
	GetObjectCommand,
	HeadObjectCommand,
	S3Client,
	S3ServiceException,
} from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { fileTypeFromStream } from 'file-type';

import { HTTP_STATUS, MIME_TYPE } from '@archeion/shared';

import type { FileStorage, SampleInput, UploadForm, UploadFormInput } from '../../application/files/fileStorage';
import type { ContentSample } from '../../domain/files/contentCheck';
import { storageKeySchema, type StorageKey } from '../../domain/nodes/storageKey';

export type StorageSettings = {
	readonly bucket: string;
	// Set for an S3-compatible server (RustFS locally); null for AWS itself.
	readonly endpoint: URL | null;
	readonly region: string;
};

// Uploads land under pending/ and only checked files are copied to objects/. The download
// distribution reads objects/ only, so an unchecked file is never served.
const PENDING_PREFIX = 'pending/';
const PUBLISHED_PREFIX = 'objects/';
// What the browser sends; the real type is set on publish, from the checked content.
const UPLOAD_CONTENT_TYPE = MIME_TYPE.octetStream;

/**
 * One client for the process. Credentials come from the SDK's default chain: the instance role
 * in production, the AWS_* variables of .env locally.
 */
export function createS3Client(settings: StorageSettings): S3Client {
	const endpointOptions = settings.endpoint === null ? {} : { endpoint: settings.endpoint.href, forcePathStyle: true };

	return new S3Client({ region: settings.region, ...endpointOptions });
}

export function createS3FileStorage(client: S3Client, bucket: string): FileStorage {
	return { createUploadForm, getPendingSize, samplePendingContent, publish, deletePending, deletePublished, copyPublished };

	async function createUploadForm(input: UploadFormInput): Promise<UploadForm> {
		// A POST, not a PUT: its policy makes the storage itself refuse any other size.
		const conditions: Parameters<typeof createPresignedPost>[1]['Conditions'] = [
			['content-length-range', input.sizeBytes, input.sizeBytes],
			['eq', '$Content-Type', UPLOAD_CONTENT_TYPE],
		];
		const presignInput = {
			Bucket: bucket,
			Key: pendingKey(input.storageKey),
			Conditions: conditions,
			Fields: { 'Content-Type': UPLOAD_CONTENT_TYPE },
			Expires: input.expiresInSeconds,
		};
		const { url, fields } = await createPresignedPost(client, presignInput);

		return { url, fields };
	}

	async function getPendingSize(storageKey: StorageKey): Promise<number | null> {
		try {
			const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: pendingKey(storageKey) }));

			return head.ContentLength ?? null;
		} catch (error) {
			if (isNotFound(error)) {
				return null;
			}

			throw error;
		}
	}

	async function samplePendingContent(input: SampleInput): Promise<ContentSample> {
		const key = pendingKey(input.storageKey);
		const lastHeadByte = Math.min(input.headBytes, input.sizeBytes) - 1;
		const headObject = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key, Range: `bytes=0-${lastHeadByte}` }));
		const head = (await headObject.Body?.transformToByteArray()) ?? new Uint8Array();
		const detectedMime = await detectMime(key);

		return { detectedMime, head };
	}

	// file-type reads only as far as it needs (an Office file is recognized by its first zip
	// entries); the request is aborted right after, so the rest of the file is not downloaded.
	async function detectMime(key: string): Promise<string | null> {
		const abortController = new AbortController();

		try {
			const object = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }), { abortSignal: abortController.signal });
			const stream = object.Body?.transformToWebStream();

			if (stream === undefined) {
				return null;
			}

			const detected = await fileTypeFromStream(stream);

			return detected?.mime ?? null;
		} finally {
			abortController.abort();
		}
	}

	async function publish(storageKey: StorageKey, contentType: string): Promise<void> {
		const copyInput = {
			Bucket: bucket,
			Key: publishedKey(storageKey),
			CopySource: `${bucket}/${pendingKey(storageKey)}`,
			MetadataDirective: 'REPLACE' as const,
			ContentType: contentType,
		};

		await client.send(new CopyObjectCommand(copyInput));
	}

	// Within the bucket, from objects/ to objects/: the copy keeps the original's content type, already
	// checked when it was published. Up to 5 GB in one call, far above the largest file accepted.
	async function copyPublished(source: StorageKey, target: StorageKey): Promise<void> {
		const copyInput = {
			Bucket: bucket,
			Key: publishedKey(target),
			CopySource: `${bucket}/${publishedKey(source)}`,
			MetadataDirective: 'COPY' as const,
		};

		await client.send(new CopyObjectCommand(copyInput));
	}

	async function deletePending(storageKey: StorageKey): Promise<void> {
		await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: pendingKey(storageKey) }));
	}

	async function deletePublished(storageKeys: ReadonlyArray<StorageKey>): Promise<ReadonlyArray<StorageKey>> {
		if (storageKeys.length === 0) {
			return [];
		}

		const objects = storageKeys.map((storageKey) => ({ Key: publishedKey(storageKey) }));
		const result = await client.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: objects, Quiet: false } }));

		return (result.Deleted ?? []).flatMap(toStorageKey);
	}
}

export function publishedKey(storageKey: StorageKey): string {
	return `${PUBLISHED_PREFIX}${storageKey}`;
}

function pendingKey(storageKey: StorageKey): string {
	return `${PENDING_PREFIX}${storageKey}`;
}

// Back from "objects/<key>" to the key; anything else is not ours and is ignored.
function toStorageKey(deleted: { readonly Key?: string }): ReadonlyArray<StorageKey> {
	const key = deleted.Key ?? '';
	const parsed = storageKeySchema.safeParse(key.slice(PUBLISHED_PREFIX.length));

	return key.startsWith(PUBLISHED_PREFIX) && parsed.success ? [parsed.data] : [];
}

function isNotFound(error: unknown): boolean {
	return error instanceof S3ServiceException && error.$metadata.httpStatusCode === HTTP_STATUS.notFound;
}
