import { GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3';
import { inject } from 'vitest';

import type { DownloadUrlSigner } from '../application/files/downloadUrlSigner';
import type { FileStorage, UploadForm } from '../application/files/fileStorage';
import { newStorageKey, type StorageKey } from '../domain/nodes/storageKey';
import { createS3DownloadUrlSigner } from '../infrastructure/storage/s3DownloadUrlSigner';
import { createS3FileStorage } from '../infrastructure/storage/s3FileStorage';
import { TEST_BUCKET, TEST_ORIGIN, TEST_STORAGE_CREDENTIALS } from './testConstants';

export type StoredObject = {
	readonly contentType: string | undefined;
	readonly bytes: Uint8Array;
};

export type TestStorage = {
	readonly storage: FileStorage;
	readonly signer: DownloadUrlSigner;
	// Sends the bytes the way the browser does: the form's fields, then the file.
	readonly postToStorage: (form: UploadForm, bytes: Uint8Array) => Promise<number>;
	// Straight through the storage, without the API: an upload waiting for its check, or one published.
	readonly uploadPending: (bytes: Uint8Array) => Promise<StorageKey>;
	readonly publishObject: (bytes: Uint8Array, contentType: string) => Promise<StorageKey>;
	readonly readPublished: (storageKey: string) => Promise<StoredObject | null>;
	readonly listKeys: (prefix: string) => Promise<ReadonlyArray<string>>;
};

const HTTP_NOT_FOUND = 404;
const STORAGE_ACCEPTED = 204;
const FORM_VALIDITY_SECONDS = 60;

/**
 * The real S3 adapter against the storage container of the run, and the means to look inside it.
 */
export function createTestStorage(): TestStorage {
	const client = new S3Client({
		endpoint: inject('storageEndpoint'),
		region: 'us-east-1',
		forcePathStyle: true,
		credentials: TEST_STORAGE_CREDENTIALS,
	});
	const storage = createS3FileStorage(client, TEST_BUCKET);
	const signer = createS3DownloadUrlSigner(client, TEST_BUCKET);

	async function postToStorage(form: UploadForm, bytes: Uint8Array): Promise<number> {
		const body = new FormData();

		for (const [name, value] of Object.entries(form.fields)) {
			body.append(name, value);
		}

		body.append('file', new Blob([bytes]));

		const response = await fetch(form.url, { method: 'POST', body, headers: { origin: TEST_ORIGIN } });

		return response.status;
	}

	async function uploadPending(bytes: Uint8Array): Promise<StorageKey> {
		const storageKey = newStorageKey();
		const form = await storage.createUploadForm({
			storageKey,
			sizeBytes: bytes.length,
			expiresInSeconds: FORM_VALIDITY_SECONDS,
		});
		const status = await postToStorage(form, bytes);

		if (status !== STORAGE_ACCEPTED) {
			throw new Error(`The storage answered ${String(status)} to the upload`);
		}

		return storageKey;
	}

	async function publishObject(bytes: Uint8Array, contentType: string): Promise<StorageKey> {
		const storageKey = await uploadPending(bytes);

		await storage.publish(storageKey, contentType);
		await storage.deletePending(storageKey);

		return storageKey;
	}

	async function readPublished(storageKey: string): Promise<StoredObject | null> {
		const key = `objects/${storageKey}`;

		try {
			const head = await client.send(new HeadObjectCommand({ Bucket: TEST_BUCKET, Key: key }));
			const object = await client.send(new GetObjectCommand({ Bucket: TEST_BUCKET, Key: key }));
			const bytes = (await object.Body?.transformToByteArray()) ?? new Uint8Array();

			return { contentType: head.ContentType, bytes };
		} catch (error) {
			const isMissing =
				typeof error === 'object' &&
				error !== null &&
				'$metadata' in error &&
				hasStatus(error.$metadata, HTTP_NOT_FOUND);

			if (isMissing) {
				return null;
			}

			throw error;
		}
	}

	async function listKeys(prefix: string): Promise<ReadonlyArray<string>> {
		const listing = await client.send(new ListObjectsV2Command({ Bucket: TEST_BUCKET, Prefix: prefix }));

		return (listing.Contents ?? []).map((object) => object.Key ?? '');
	}

	return { storage, signer, postToStorage, uploadPending, publishObject, readPublished, listKeys };
}

function hasStatus(metadata: unknown, status: number): boolean {
	return (
		typeof metadata === 'object' &&
		metadata !== null &&
		'httpStatusCode' in metadata &&
		metadata.httpStatusCode === status
	);
}
