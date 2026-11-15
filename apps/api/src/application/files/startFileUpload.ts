import { MAX_ITEMS_PER_USER, USER_QUOTA_BYTES, type NodeId, type UserId } from '@archeion/shared';

import { newStorageKey, type StorageKey } from '../../domain/nodes/storageKey';
import type { FileStorage } from './fileStorage';
import type { UploadTicket } from './startUpload';
import { STALE_UPLOAD_GRACE_SECONDS, UPLOAD_TICKET_TTL_SECONDS } from './uploadPolicy';
import type { PendingUpload, UploadRepository } from './uploadRepository';

export type NewFileContent = {
	readonly ownerId: UserId;
	readonly fileId: NodeId;
	// The file's `updatedAt` when the client read the content it changed.
	readonly baseUpdatedAt: Date;
	readonly sizeBytes: number;
	readonly storageKey: StorageKey;
	readonly expiresInSeconds: number;
	readonly itemLimit: number;
	readonly quotaBytes: number;
};

export interface FileUploadRepository {
	// In one transaction, under the owner's row: takes an item slot, reserves the bytes and inserts
	// a pending upload that replaces the file when it completes. Throws NotFoundError (the file is
	// not the owner's, or is in the trash), VersionConflictError (the file changed after
	// `baseUpdatedAt`), ItemLimitReachedError or QuotaExceededError, and then changes nothing.
	createPendingContent(content: NewFileContent): Promise<PendingUpload>;
}

export type StartFileUploadDependencies = {
	readonly uploads: Pick<UploadRepository, 'releaseStale'>;
	readonly fileUploads: FileUploadRepository;
	readonly storage: FileStorage;
};

export type StartFileUploadInput = {
	readonly ownerId: UserId;
	readonly fileId: NodeId;
	readonly baseUpdatedAt: Date;
	readonly sizeBytes: number;
};

export type StartFileUpload = (input: StartFileUploadInput) => Promise<UploadTicket>;

/**
 * A new content for a file named by its id, as the editor saves it, over the version the client
 * read: the file keeps its id, and its place and name are whatever they are when the upload
 * completes. The upload itself completes as any other.
 */
export function buildStartFileUpload(dependencies: StartFileUploadDependencies): StartFileUpload {
	const { uploads, fileUploads, storage } = dependencies;

	return async function startFileUpload(input: StartFileUploadInput): Promise<UploadTicket> {
		// Abandoned uploads would otherwise hold slots this one needs, as a plain upload frees them.
		await uploads.releaseStale(input.ownerId, STALE_UPLOAD_GRACE_SECONDS);

		const content = {
			...input,
			storageKey: newStorageKey(),
			expiresInSeconds: UPLOAD_TICKET_TTL_SECONDS,
			itemLimit: MAX_ITEMS_PER_USER,
			quotaBytes: USER_QUOTA_BYTES,
		};
		const pending = await fileUploads.createPendingContent(content);
		const formInput = { storageKey: pending.storageKey, sizeBytes: pending.sizeBytes, expiresInSeconds: UPLOAD_TICKET_TTL_SECONDS };
		const form = await storage.createUploadForm(formInput);

		return { ...form, uploadId: pending.id, name: pending.name, expiresAt: pending.expiresAt };
	};
}
