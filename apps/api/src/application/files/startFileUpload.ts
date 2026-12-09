import { MAX_ITEMS_PER_USER, USER_QUOTA_BYTES, type NodeId, type UserId } from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import { NotFoundError, VersionConflictError } from '../../domain/errors';
import { newStorageKey, type StorageKey } from '../../domain/nodes/storageKey';
import { refusalError, type ReservationRefusal } from '../shared/usageReservations';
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

export type PendingContentCreation =
	| { readonly status: 'created'; readonly upload: PendingUpload }
	// The file is not the owner's, or is in the trash.
	| { readonly status: 'notFound' }
	// The file changed after `baseUpdatedAt`.
	| { readonly status: 'changed' }
	| ReservationRefusal;

export interface FileUploadRepository {
	// In one transaction under the owner's row. Changes nothing when it answers without an upload.
	createPendingContent(content: NewFileContent): Promise<PendingContentCreation>;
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
 * Over the version the client read. The file keeps its id; its place and name are whatever they are when the upload
 * completes, as any other.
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
		const pending = uploadOf(await fileUploads.createPendingContent(content));
		const formInput = {
			storageKey: pending.storageKey,
			sizeBytes: pending.sizeBytes,
			expiresInSeconds: UPLOAD_TICKET_TTL_SECONDS,
		};
		const form = await storage.createUploadForm(formInput);

		return { ...form, uploadId: pending.id, name: pending.name, expiresAt: pending.expiresAt };
	};
}

function uploadOf(creation: PendingContentCreation): PendingUpload {
	switch (creation.status) {
		case STATUS.created:
			return creation.upload;
		case STATUS.notFound:
			throw new NotFoundError('File not found');
		case STATUS.changed:
			throw new VersionConflictError('The file changed after its content was read');
		default:
			throw refusalError(creation);
	}
}
