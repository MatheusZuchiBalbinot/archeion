import { setTimeout as wait } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';

import { MIME_TYPE } from '@archeion/shared';

import { newStorageKey } from '../../domain/nodes/storageKey';
import { SAMPLE_FILES } from '../../test/sampleFiles';
import { createTestStorage } from '../../test/testStorage';

const FORM_VALIDITY_SECONDS = 60;
const SHORTEST_VALIDITY_SECONDS = 1;
const PAST_THE_VALIDITY_MS = 2500;
const HEAD_BYTES = 4;
const STORAGE_ACCEPTED = 204;
const TEXT_CONTENT_TYPE = `${MIME_TYPE.plainText}; charset=utf-8`;

// What the use cases count on from the storage, against the real adapter and the storage of the run.
describe('the S3 file storage', () => {
	const { storage, postToStorage, uploadPending, publishObject, readPublished } = createTestStorage();

	describe('an upload form', () => {
		it('takes a file of exactly the size it was made for', async () => {
			const storageKey = newStorageKey();
			const form = await storage.createUploadForm({
				storageKey,
				sizeBytes: SAMPLE_FILES.png.length,
				expiresInSeconds: FORM_VALIDITY_SECONDS,
			});

			expect(await storage.getPendingSize(storageKey)).toBeNull();
			expect(await postToStorage(form, SAMPLE_FILES.png)).toBe(STORAGE_ACCEPTED);
			expect(await storage.getPendingSize(storageKey)).toBe(SAMPLE_FILES.png.length);
		});

		it('refuses a file of another size', async () => {
			const storageKey = newStorageKey();
			const form = await storage.createUploadForm({
				storageKey,
				sizeBytes: SAMPLE_FILES.png.length + 1,
				expiresInSeconds: FORM_VALIDITY_SECONDS,
			});

			expect(await postToStorage(form, SAMPLE_FILES.png)).not.toBe(STORAGE_ACCEPTED);
			expect(await storage.getPendingSize(storageKey)).toBeNull();
		});

		it('refuses a file once it runs out', async () => {
			const storageKey = newStorageKey();
			const form = await storage.createUploadForm({
				storageKey,
				sizeBytes: SAMPLE_FILES.png.length,
				expiresInSeconds: SHORTEST_VALIDITY_SECONDS,
			});

			await wait(PAST_THE_VALIDITY_MS);

			expect(await postToStorage(form, SAMPLE_FILES.png)).not.toBe(STORAGE_ACCEPTED);
			expect(await storage.getPendingSize(storageKey)).toBeNull();
		});
	});

	describe('a pending upload', () => {
		it('gives its first bytes and the type its content shows', async () => {
			const storageKey = await uploadPending(SAMPLE_FILES.png);
			const sample = await storage.samplePendingContent({
				storageKey,
				sizeBytes: SAMPLE_FILES.png.length,
				headBytes: HEAD_BYTES,
			});

			expect(sample).toEqual({ detectedMime: MIME_TYPE.png, head: SAMPLE_FILES.png.slice(0, HEAD_BYTES) });
		});

		it('gives the whole file when it is shorter than the sample, and no type for plain text', async () => {
			const storageKey = await uploadPending(SAMPLE_FILES.text);
			const headBytes = SAMPLE_FILES.text.length * 2;
			const sample = await storage.samplePendingContent({ storageKey, sizeBytes: SAMPLE_FILES.text.length, headBytes });

			expect(sample).toEqual({ detectedMime: null, head: SAMPLE_FILES.text });
		});

		it('is published under the checked type, and is gone once deleted', async () => {
			const storageKey = await uploadPending(SAMPLE_FILES.text);

			expect(await readPublished(storageKey)).toBeNull();

			await storage.publish(storageKey, TEXT_CONTENT_TYPE);
			await storage.deletePending(storageKey);

			expect(await readPublished(storageKey)).toEqual({ contentType: TEXT_CONTENT_TYPE, bytes: SAMPLE_FILES.text });
			expect(await storage.getPendingSize(storageKey)).toBeNull();
		});

		// Skipped until publish copies only the object that was checked: that code goes with the rest of
		// the AWS code, and the ETag read with the size will then be passed along here.
		it.skip('is not published when its bytes change after the check', async () => {
			const storageKey = newStorageKey();
			const sizeBytes = SAMPLE_FILES.png.length;
			const form = await storage.createUploadForm({ storageKey, sizeBytes, expiresInSeconds: FORM_VALIDITY_SECONDS });

			expect(await postToStorage(form, SAMPLE_FILES.png)).toBe(STORAGE_ACCEPTED);
			await storage.samplePendingContent({ storageKey, sizeBytes, headBytes: HEAD_BYTES });
			// The same form posted again, within its validity, with other bytes of the same size.
			expect(await postToStorage(form, new TextEncoder().encode('x'.repeat(sizeBytes)))).toBe(STORAGE_ACCEPTED);

			await expect(storage.publish(storageKey, MIME_TYPE.png)).rejects.toThrow();
			expect(await readPublished(storageKey)).toBeNull();
		});

		it('takes the deletion of one that is already gone', async () => {
			await expect(storage.deletePending(newStorageKey())).resolves.toBeUndefined();
		});
	});

	describe('a published object', () => {
		it('is copied, inside storage, with its bytes and its type', async () => {
			const source = await publishObject(SAMPLE_FILES.text, TEXT_CONTENT_TYPE);
			const target = newStorageKey();

			await storage.copyPublished(source, target);

			expect(await readPublished(target)).toEqual({ contentType: TEXT_CONTENT_TYPE, bytes: SAMPLE_FILES.text });
		});

		it('cannot be copied once gone', async () => {
			await expect(storage.copyPublished(newStorageKey(), newStorageKey())).rejects.toThrow();
		});

		it('is deleted, and the keys already missing count as deleted too', async () => {
			const present = await publishObject(SAMPLE_FILES.text, TEXT_CONTENT_TYPE);
			const missing = newStorageKey();
			const deleted = await storage.deletePublished([present, missing]);

			expect([...deleted].sort()).toEqual([present, missing].sort());
			expect(await readPublished(present)).toBeNull();
		});

		it('deletes nothing for no keys', async () => {
			expect(await storage.deletePublished([])).toEqual([]);
		});
	});
});
