import {
	MAX_ITEMS_PER_USER,
	USER_QUOTA_BYTES,
	type NameConflictChoice,
	type NodeId,
	type NodeName,
	type UploadLinkId,
	type UserId,
} from '@archeion/shared';

import { FILE_TYPE_POLICY } from '../../constants/archeion';
import { FileTypeNotAllowedError } from '../../domain/errors';
import { expectedContentOf, type FileTypePolicy } from '../../domain/files/fileTypePolicy';
import { newStorageKey } from '../../domain/nodes/storageKey';
import type { Transact } from '../shared/transact';
import type { FileStorage, UploadForm } from './fileStorage';
import { STALE_UPLOAD_GRACE_SECONDS, UPLOAD_TICKET_TTL_SECONDS } from './uploadPolicy';
import type { UploadRepository } from './uploadRepository';

// What starting an upload writes in the owner's transaction: the pending upload, its slot and bytes.
export type UploadStart = {
	readonly uploads: Pick<UploadRepository, 'createPending'>;
};

export type StartUploadDependencies = {
	readonly transact: Transact<UploadStart>;
	readonly storage: FileStorage;
	// For the owner's own uploads; one through a link takes only the known types.
	readonly fileTypes: FileTypePolicy;
};

export type StartUploadInput = {
	readonly ownerId: UserId;
	readonly parentId: NodeId;
	readonly name: NodeName;
	readonly sizeBytes: number;
	readonly onConflict: NameConflictChoice;
	// Through a link without an account, or null for the owner's own.
	readonly uploadLinkId: UploadLinkId | null;
};

export type UploadTicket = UploadForm & {
	readonly uploadId: NodeId;
	readonly name: string;
	readonly expiresAt: Date;
};

export type StartUpload = (input: StartUploadInput) => Promise<UploadTicket>;

/**
 * Checks the name and the limits, holds the slot and the bytes, and hands out a presigned form
 * for the browser to send the file straight to storage.
 */
export function buildStartUpload(dependencies: StartUploadDependencies): StartUpload {
	const { transact, storage, fileTypes } = dependencies;

	return async function startUpload(input: StartUploadInput): Promise<UploadTicket> {
		const policy = input.uploadLinkId === null ? fileTypes : FILE_TYPE_POLICY.knownOnly;

		if (expectedContentOf(input.name, policy) === null) {
			throw new FileTypeNotAllowedError('This file extension is not allowed');
		}

		const newUpload = {
			...input,
			storageKey: newStorageKey(),
			expiresInSeconds: UPLOAD_TICKET_TTL_SECONDS,
			itemLimit: MAX_ITEMS_PER_USER,
			quotaBytes: USER_QUOTA_BYTES,
			staleAfterSeconds: STALE_UPLOAD_GRACE_SECONDS,
		};
		const pending = await transact(input.ownerId, ({ uploads }) => uploads.createPending(newUpload));
		const formInput = { storageKey: pending.storageKey, sizeBytes: pending.sizeBytes, expiresInSeconds: UPLOAD_TICKET_TTL_SECONDS };
		const form = await storage.createUploadForm(formInput);

		return { ...form, uploadId: pending.id, name: pending.name, expiresAt: pending.expiresAt };
	};
}
