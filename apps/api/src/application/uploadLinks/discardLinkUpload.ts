import type { NodeId } from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import { NotFoundError } from '../../domain/errors';
import type { FileStorage } from '../files/fileStorage';
import type { UploadRepository } from '../files/uploadRepository';
import type { FailureLog } from '../shared/failureLog';
import { findOpenUploadLink } from './openUploadLink';
import type { UploadLinkRepository } from './uploadLinkRepository';

export type DiscardLinkUploadDependencies = {
	readonly uploadLinks: UploadLinkRepository;
	readonly uploads: UploadRepository;
	readonly storage: FileStorage;
	readonly failureLog: FailureLog;
};

export type DiscardLinkUploadInput = {
	readonly token: string;
	readonly uploadId: NodeId;
};

export type DiscardLinkUpload = (input: DiscardLinkUploadInput) => Promise<void>;

/**
 * An upload the sender canceled, or whose bytes never reached the storage: its name, the link's
 * slot and the owner's bytes free at once, instead of after the form expires, so sending the file
 * again finds no invisible item holding them. Only a pending upload into this link's folder; one
 * that became a file stays one.
 */
export function buildDiscardLinkUpload({ uploadLinks, uploads, storage, failureLog }: DiscardLinkUploadDependencies): DiscardLinkUpload {
	return async function discardLinkUpload(input: DiscardLinkUploadInput): Promise<void> {
		const link = await findOpenUploadLink(uploadLinks, input.token);
		const upload = await uploads.findOwned(link.ownerId, input.uploadId);
		const isPendingHere = upload?.status === STATUS.pending && upload.parentId === link.folder.id;

		if (!isPendingHere) {
			throw new NotFoundError('Upload not found');
		}

		await uploads.discard(link.ownerId, upload.id);

		try {
			await storage.deletePending(upload.storageKey);
		} catch (error) {
			// The row is gone, so nothing reaches the object: the bucket's rule for pending/ deletes it after a day.
			failureLog.warn({ err: error, uploadId: upload.id }, 'could not delete a pending object; the bucket rule will');
		}
	};
}
