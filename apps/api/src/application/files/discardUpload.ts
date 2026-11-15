import type { NodeId, UserId } from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import { NotFoundError } from '../../domain/errors';
import type { FailureLog } from '../shared/failureLog';
import type { FileStorage } from './fileStorage';
import type { PendingUpload, UploadRepository } from './uploadRepository';

export type DiscardUploadDependencies = {
	readonly uploads: UploadRepository;
	readonly storage: FileStorage;
	readonly failureLog: FailureLog;
};

export type DiscardUploadInput = {
	readonly ownerId: UserId;
	readonly uploadId: NodeId;
};

export type DiscardUpload = (input: DiscardUploadInput) => Promise<void>;

/**
 * An upload the person canceled: its name, slot and bytes free at once, instead of an hour after
 * the ticket expires, so trying again finds no invisible item holding the name. A completed upload
 * is a file by now and stays one.
 */
export function buildDiscardUpload(dependencies: DiscardUploadDependencies): DiscardUpload {
	return async function discardUpload(input: DiscardUploadInput): Promise<void> {
		const upload = await dependencies.uploads.findOwned(input.ownerId, input.uploadId);

		if (upload?.status !== STATUS.pending) {
			throw new NotFoundError('Upload not found');
		}

		await discardPendingUpload(dependencies, input.ownerId, upload);
	};
}

/**
 * Deletes an upload found pending and its object, for the owner's own uploads and a link's alike.
 */
export async function discardPendingUpload(dependencies: DiscardUploadDependencies, ownerId: UserId, upload: PendingUpload): Promise<void> {
	const hasDiscarded = await dependencies.uploads.discard(ownerId, upload.id);

	// It completed in between: it is a file now, and its object is no longer in pending/.
	if (!hasDiscarded) {
		throw new NotFoundError('Upload not found');
	}

	try {
		await dependencies.storage.deletePending(upload.storageKey);
	} catch (error) {
		// The row is gone, so nothing reaches the object: the bucket's rule for pending/ deletes it after a day.
		dependencies.failureLog.warn({ err: error, uploadId: upload.id }, 'could not delete a pending object; the bucket rule will');
	}
}
