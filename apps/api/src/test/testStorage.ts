import { GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3';
import { inject } from 'vitest';

import type { UploadTicket } from '@archeion/shared';

import type { DownloadUrlSigner } from '../application/files/downloadUrlSigner';
import type { FileStorage } from '../application/files/fileStorage';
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
	// Sends the bytes the way the browser does: the ticket's form fields, then the file.
	readonly postToStorage: (ticket: UploadTicket, bytes: Uint8Array) => Promise<number>;
	readonly readPublished: (storageKey: string) => Promise<StoredObject | null>;
	readonly listKeys: (prefix: string) => Promise<ReadonlyArray<string>>;
};

const HTTP_NOT_FOUND = 404;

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

	async function postToStorage(ticket: UploadTicket, bytes: Uint8Array): Promise<number> {
		const form = new FormData();

		for (const [name, value] of Object.entries(ticket.fields)) {
			form.append(name, value);
		}

		form.append('file', new Blob([bytes]));

		const response = await fetch(ticket.url, { method: 'POST', body: form, headers: { origin: TEST_ORIGIN } });

		return response.status;
	}

	async function readPublished(storageKey: string): Promise<StoredObject | null> {
		const key = `objects/${storageKey}`;

		try {
			const head = await client.send(new HeadObjectCommand({ Bucket: TEST_BUCKET, Key: key }));
			const object = await client.send(new GetObjectCommand({ Bucket: TEST_BUCKET, Key: key }));
			const bytes = (await object.Body?.transformToByteArray()) ?? new Uint8Array();

			return { contentType: head.ContentType, bytes };
		} catch (error) {
			const isMissing = typeof error === 'object' && error !== null && '$metadata' in error && hasStatus(error.$metadata, HTTP_NOT_FOUND);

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

	const storage = createS3FileStorage(client, TEST_BUCKET);
	const signer = createS3DownloadUrlSigner(client, TEST_BUCKET);

	return { storage, signer, postToStorage, readPublished, listKeys };
}

function hasStatus(metadata: unknown, status: number): boolean {
	return typeof metadata === 'object' && metadata !== null && 'httpStatusCode' in metadata && metadata.httpStatusCode === status;
}
