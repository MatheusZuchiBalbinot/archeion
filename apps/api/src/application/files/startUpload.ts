import { allowedFileTypeOf, MAX_ITEMS_PER_USER, USER_QUOTA_BYTES, type NodeId, type NodeName, type UserId } from '@archeion/shared';

import { FileTypeNotAllowedError, NotFoundError } from '../../domain/errors';
import { newStorageKey } from '../../domain/files/storageKey';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { FileStorage, UploadForm } from './fileStorage';
import { STALE_UPLOAD_GRACE_SECONDS, UPLOAD_TICKET_TTL_SECONDS } from './uploadPolicy';
import type { UploadRepository } from './uploadRepository';

export type StartUploadDependencies = {
	readonly nodes: NodeRepository;
	readonly uploads: UploadRepository;
	readonly storage: FileStorage;
};

export type StartUploadInput = {
	readonly ownerId: UserId;
	readonly parentId: NodeId;
	readonly name: NodeName;
	readonly sizeBytes: number;
};

export type UploadTicket = UploadForm & {
	readonly uploadId: NodeId;
	readonly expiresAt: Date;
};

export type StartUpload = (input: StartUploadInput) => Promise<UploadTicket>;

/**
 * Checks the name and the limits, holds the slot and the bytes, and hands out a presigned form
 * for the browser to send the file straight to storage.
 */
export function buildStartUpload(dependencies: StartUploadDependencies): StartUpload {
	const { nodes, uploads, storage } = dependencies;

	return async function startUpload(input: StartUploadInput): Promise<UploadTicket> {
		if (allowedFileTypeOf(input.name) === null) {
			throw new FileTypeNotAllowedError('This file extension is not allowed');
		}

		const parent = await nodes.findOwnedFolder(input.ownerId, input.parentId);

		if (parent === null) {
			throw new NotFoundError('Parent folder not found');
		}

		const newUpload = {
			...input,
			storageKey: newStorageKey(),
			expiresInSeconds: UPLOAD_TICKET_TTL_SECONDS,
			itemLimit: MAX_ITEMS_PER_USER,
			quotaBytes: USER_QUOTA_BYTES,
			staleAfterSeconds: STALE_UPLOAD_GRACE_SECONDS,
		};
		const pending = await uploads.createPending(newUpload);
		const formInput = { storageKey: pending.storageKey, sizeBytes: pending.sizeBytes, expiresInSeconds: UPLOAD_TICKET_TTL_SECONDS };
		const form = await storage.createUploadForm(formInput);

		return { ...form, uploadId: pending.id, expiresAt: pending.expiresAt };
	};
}
