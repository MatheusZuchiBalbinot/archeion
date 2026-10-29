import { allowedFileTypeOf, type NodeId, type UserId } from '@archeion/shared';

import { FileContentRejectedError, NotFoundError, UploadNotReceivedError } from '../../domain/errors';
import { checkContent, TEXT_SAMPLE_BYTES } from '../../domain/files/contentCheck';
import type { StoredFile } from '../../domain/nodes/node';
import type { NodeEventLog } from '../activity/nodeEventLog';
import type { FileStorage } from './fileStorage';
import type { PendingUpload, UploadRecord, UploadRepository } from './uploadRepository';

export type CompleteUploadDependencies = {
	readonly uploads: UploadRepository;
	readonly storage: FileStorage;
	readonly events: NodeEventLog;
};

export type CompleteUploadInput = {
	readonly ownerId: UserId;
	readonly uploadId: NodeId;
};

export type CompleteUpload = (input: CompleteUploadInput) => Promise<StoredFile>;

/**
 * Checks what the browser sent against the extension and, if it passes, publishes it. Calling it
 * again for a file already published returns that file: a retried request is harmless.
 */
export function buildCompleteUpload(dependencies: CompleteUploadDependencies): CompleteUpload {
	const { uploads, storage, events } = dependencies;

	return async function completeUpload(input: CompleteUploadInput): Promise<StoredFile> {
		const upload = await findUploadOrFail(input);

		if (upload.status === 'ready') {
			return upload.file;
		}

		const contentType = await checkReceivedContent(upload);

		if (contentType === null) {
			await storage.deletePending(upload.storageKey);
			await uploads.discard(input.ownerId, upload.id);

			throw new FileContentRejectedError('The content does not match the extension');
		}

		// Published before the row turns ready: if the API stops in between, a retry publishes
		// again (a copy over the same key) and then marks it.
		await storage.publish(upload.storageKey, contentType);

		const file = (await uploads.markReady({ ...input, contentType })) ?? (await findReadyFileOrFail(input));

		await deletePendingQuietly(upload);
		await events.record({ kind: 'created', ownerId: input.ownerId, nodeId: file.id, name: file.name });

		return file;
	};

	async function findUploadOrFail(input: CompleteUploadInput): Promise<UploadRecord> {
		const upload = await uploads.findOwned(input.ownerId, input.uploadId);

		if (upload === null) {
			throw new NotFoundError('Upload not found');
		}

		return upload;
	}

	async function findReadyFileOrFail(input: CompleteUploadInput): Promise<StoredFile> {
		const upload = await findUploadOrFail(input);

		if (upload.status !== 'ready') {
			throw new Error('The upload is neither pending nor ready');
		}

		return upload.file;
	}

	// The content type to publish with, or null when the bytes are not what the name promised.
	async function checkReceivedContent(upload: PendingUpload): Promise<string | null> {
		const receivedSize = await storage.getPendingSize(upload.storageKey);

		if (receivedSize === null) {
			throw new UploadNotReceivedError('Nothing was uploaded yet');
		}

		const expected = allowedFileTypeOf(upload.name);
		// The storage policy pins the size, so a different one means the bytes are not to be trusted.
		const isSizeAsDeclared = receivedSize === upload.sizeBytes;

		if (expected === null || !isSizeAsDeclared) {
			return null;
		}

		const sample = await storage.samplePendingContent({ storageKey: upload.storageKey, sizeBytes: upload.sizeBytes, headBytes: TEXT_SAMPLE_BYTES });
		const verdict = checkContent(expected, sample);

		return verdict.isAccepted ? verdict.contentType : null;
	}

	async function deletePendingQuietly(upload: PendingUpload): Promise<void> {
		try {
			await storage.deletePending(upload.storageKey);
		} catch {
			// The file is already published; a pending copy left behind is deleted by the bucket's
			// lifecycle rule for pending/ after a day (PLAN.md, Fase 7).
		}
	}
}
