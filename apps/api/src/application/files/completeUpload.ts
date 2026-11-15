import { allowedFileTypeOf, fileCategoryOf, MAX_FILE_VERSIONS, type NodeId, type UserId } from '@archeion/shared';

import { SETTLED, STATUS, UPLOAD_OUTCOME, UPLOAD_SOURCE } from '../../constants/archeion';
import { FileContentRejectedError, NotFoundError, UploadNotReceivedError, VersionConflictError } from '../../domain/errors';
import { checkContent, TEXT_SAMPLE_BYTES } from '../../domain/files/contentCheck';
import type { StoredFile } from '../../domain/nodes/node';
import type { OrganizeUpload } from '../rules/organizeUpload';
import type { FailureLog } from '../shared/failureLog';
import type { NodeEventLog } from '../shared/nodeEventLog';
import type { ProductEvent, ProductEvents } from '../shared/productEvents';
import type { FileStorage } from './fileStorage';
import type { PendingUpload, PublishedUpload, UploadRecord, UploadRepository } from './uploadRepository';

export type CompleteUploadDependencies = {
	readonly uploads: UploadRepository;
	readonly storage: FileStorage;
	readonly events: NodeEventLog;
	// The owner's rules, for a new file that lands in My files.
	readonly organize: OrganizeUpload;
	readonly productEvents: ProductEvents;
	readonly failureLog: FailureLog;
};

// Who sent the file: the owner, or someone without an account through one of their upload links.
export type UploadSource = 'owner' | 'uploadLink';

export type CompleteUploadInput = {
	readonly ownerId: UserId;
	readonly uploadId: NodeId;
	readonly source: UploadSource;
};

export type CompleteUpload = (input: CompleteUploadInput) => Promise<StoredFile>;

/**
 * Checks what the browser sent against the extension and, if it passes, publishes it: as a file of
 * its own, or as the new content of the file it replaces. Calling it again for a file already
 * published returns that file, also while the first call is still running: a retried request is
 * harmless.
 */
export function buildCompleteUpload(dependencies: CompleteUploadDependencies): CompleteUpload {
	const { uploads, storage, events, organize, productEvents, failureLog } = dependencies;

	return async function completeUpload(input: CompleteUploadInput): Promise<StoredFile> {
		const upload = await findUploadOrFail(input);

		if (upload.status === STATUS.ready) {
			return upload.file;
		}

		const published = await publishOnce(input, upload);

		// Another request completed it first, and recorded what happened.
		if (published === null) {
			return findReadyFileOrFail(input);
		}

		await recordPublished(input, published);
		const uploaded: ProductEvent = {
			name: 'file_uploaded',
			ownerId: input.ownerId,
			category: fileCategoryOf(published.file.name),
			sizeBytes: published.file.sizeBytes,
			byLink: input.source === UPLOAD_SOURCE.uploadLink,
		};

		productEvents.record(uploaded);

		// A new version stays where its file is; only a new file is sorted by the rules.
		return published.kind === UPLOAD_OUTCOME.created ? organize({ ownerId: input.ownerId, file: published.file }) : published.file;
	};

	// The content checked and published, or null when another request published it first. Two
	// completions of one upload at once (a retry sent while the first was still running): the first
	// publishes and deletes the pending object, and the second then finds it gone. Only this step is
	// read that way; a failure after it is a failure.
	async function publishOnce(input: CompleteUploadInput, upload: PendingUpload): Promise<PublishedUpload | null> {
		try {
			return await publishChecked(input, upload);
		} catch (error) {
			const latest = await uploads.findOwned(input.ownerId, input.uploadId);

			if (latest?.status !== STATUS.ready) {
				throw error;
			}

			return null;
		}
	}

	async function publishChecked(input: CompleteUploadInput, upload: PendingUpload): Promise<PublishedUpload | null> {
		const contentType = await checkReceivedContent(upload);

		// The row goes first: it holds the slot and the bytes, and the pending object expires anyway.
		if (contentType === null) {
			await uploads.discard(input.ownerId, upload.id);
			await deletePendingQuietly(upload);

			throw new FileContentRejectedError('The content does not match the extension');
		}

		// Published before the row turns ready: if the API stops in between, a retry publishes
		// again (a copy over the same key) and then marks it.
		await storage.publish(upload.storageKey, contentType);

		const published = await markReadyOrDiscard(input, upload, contentType);

		await deletePendingQuietly(upload);

		return published;
	}

	// A replacement the file outran is given up whole, as refused content is: the person chooses
	// again, against the file as it is now.
	async function markReadyOrDiscard(input: CompleteUploadInput, upload: PendingUpload, contentType: string): Promise<PublishedUpload | null> {
		try {
			return await uploads.markReady({ ownerId: input.ownerId, uploadId: input.uploadId, contentType, maxVersions: MAX_FILE_VERSIONS });
		} catch (error) {
			if (!(error instanceof VersionConflictError)) {
				throw error;
			}

			await uploads.discard(input.ownerId, upload.id);
			await deletePendingQuietly(upload);
			await deletePublishedQuietly(upload);

			throw error;
		}
	}

	async function recordPublished({ ownerId, source }: CompleteUploadInput, published: PublishedUpload): Promise<void> {
		const { file } = published;

		if (published.kind === UPLOAD_OUTCOME.updated) {
			await events.record({ kind: 'updated', ownerId, nodeId: file.id });

			return;
		}

		await events.record({ kind: source === UPLOAD_SOURCE.uploadLink ? 'received' : 'created', ownerId, nodeId: file.id, name: file.name });
	}

	async function findUploadOrFail(input: CompleteUploadInput): Promise<UploadRecord> {
		const upload = await uploads.findOwned(input.ownerId, input.uploadId);

		if (upload === null) {
			throw new NotFoundError('Upload not found');
		}

		return upload;
	}

	async function findReadyFileOrFail(input: CompleteUploadInput): Promise<StoredFile> {
		const upload = await findUploadOrFail(input);

		if (upload.status !== STATUS.ready) {
			throw new Error('The upload is neither pending nor ready');
		}

		return upload.file;
	}

	// The content type to publish with, or null when the bytes are not what the name promised.
	async function checkReceivedContent(upload: PendingUpload): Promise<string | null> {
		const sampleInput = { storageKey: upload.storageKey, sizeBytes: upload.sizeBytes, headBytes: TEXT_SAMPLE_BYTES };
		// Both at once, one round trip to storage instead of two: reading the sample of an object that
		// never arrived fails, and then only the missing object counts.
		const [size, sample] = await Promise.allSettled([storage.getPendingSize(upload.storageKey), storage.samplePendingContent(sampleInput)]);

		if (size.status === SETTLED.rejected) {
			throw size.reason;
		}

		if (size.value === null) {
			throw new UploadNotReceivedError('Nothing was uploaded yet');
		}

		const expected = allowedFileTypeOf(upload.name);
		// The storage policy pins the size, so a different one means the bytes are not to be trusted.
		const isSizeAsDeclared = size.value === upload.sizeBytes;

		if (expected === null || !isSizeAsDeclared) {
			return null;
		}

		if (sample.status === SETTLED.rejected) {
			throw sample.reason;
		}

		const verdict = checkContent(expected, sample.value);

		return verdict.isAccepted ? verdict.contentType : null;
	}

	async function deletePublishedQuietly(upload: PendingUpload): Promise<void> {
		try {
			await storage.deletePublished([upload.storageKey]);
		} catch (error) {
			// Nothing points at it any more; the object stays behind, out of every quota.
			failureLog.warn({ err: error, uploadId: upload.id }, 'could not delete the object of a discarded upload');
		}
	}

	async function deletePendingQuietly(upload: PendingUpload): Promise<void> {
		try {
			await storage.deletePending(upload.storageKey);
		} catch (error) {
			// Nothing reaches it any more (published, or refused): a pending object left behind is
			// deleted by the bucket's lifecycle rule for pending/ after a day.
			failureLog.warn({ err: error, uploadId: upload.id }, 'could not delete a pending object; the bucket rule will');
		}
	}
}
