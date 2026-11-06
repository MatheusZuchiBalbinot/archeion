import { allowedFileTypeOf, fileCategoryOf, MAX_FILE_VERSIONS, type NodeId, type UserId } from '@archeion/shared';

import { STATUS, UPLOAD_OUTCOME, UPLOAD_SOURCE } from '../../constants/archeion';
import { FileContentRejectedError, NotFoundError, UploadNotReceivedError } from '../../domain/errors';
import { checkContent, TEXT_SAMPLE_BYTES } from '../../domain/files/contentCheck';
import type { StoredFile } from '../../domain/nodes/node';
import type { OrganizeUpload } from '../rules/organizeUpload';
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
 * published returns that file: a retried request is harmless.
 */
export function buildCompleteUpload(dependencies: CompleteUploadDependencies): CompleteUpload {
	const { uploads, storage, events, organize, productEvents } = dependencies;

	return async function completeUpload(input: CompleteUploadInput): Promise<StoredFile> {
		const upload = await findUploadOrFail(input);

		if (upload.status === STATUS.ready) {
			return upload.file;
		}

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

		const published = await uploads.markReady({ ownerId: input.ownerId, uploadId: input.uploadId, contentType, maxVersions: MAX_FILE_VERSIONS });

		await deletePendingQuietly(upload);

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
			// Nothing reaches it any more (published, or refused): a pending object left behind is
			// deleted by the bucket's lifecycle rule for pending/ after a day.
		}
	}
}
