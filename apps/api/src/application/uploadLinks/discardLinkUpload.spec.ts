import { describe, expect, it, vi } from 'vitest';

import { nodeIdSchema, uploadLinkIdSchema, userIdSchema } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import { newStorageKey } from '../../domain/nodes/storageKey';
import type { UploadDiscard } from '../files/discardUpload';
import type { FileStorage } from '../files/fileStorage';
import type { UploadRecord, UploadRepository } from '../files/uploadRepository';
import type { Transact } from '../shared/transact';
import { buildDiscardLinkUpload } from './discardLinkUpload';
import type { OpenUploadLink, UploadLinkRepository } from './uploadLinkRepository';

const OWNER_ID = userIdSchema.parse('0193a7a0-0000-7000-8000-000000000001');
const FOLDER_ID = nodeIdSchema.parse('0193a7a0-0000-7000-8000-000000000002');
const UPLOAD_ID = nodeIdSchema.parse('0193a7a0-0000-7000-8000-000000000003');
const LINK_ID = uploadLinkIdSchema.parse('0193a7a0-0000-7000-8000-000000000004');

describe('discardLinkUpload', () => {
	// As with the owner's own upload: the completion can land between finding the upload pending and
	// deleting it, and then the file it made stays and the sender hears there is nothing to cancel.
	it('answers not found, and leaves storage alone, when the upload completed while it was canceled', async () => {
		const createdAt = new Date();
		const link: OpenUploadLink = {
			id: LINK_ID,
			ownerId: OWNER_ID,
			folder: {
				kind: 'folder',
				id: FOLDER_ID,
				ownerId: OWNER_ID,
				parentId: null,
				color: null,
				name: 'Recebidos',
				createdAt,
				updatedAt: createdAt,
				starredAt: null,
			},
			passwordHash: null,
			filesLeft: 3,
			expiresAt: createdAt,
		};
		const pending = {
			status: 'pending',
			id: UPLOAD_ID,
			parentId: FOLDER_ID,
			name: 'notas.txt',
			sizeBytes: 10,
			storageKey: newStorageKey(),
			expiresAt: createdAt,
		} satisfies UploadRecord;
		const uploadLinks = { findOpen: vi.fn().mockResolvedValue(link) };
		const uploads = { findOwned: vi.fn().mockResolvedValue(pending), discard: vi.fn().mockResolvedValue(false) };
		const storage = { deletePending: vi.fn() };
		const dependencies = {
			uploadLinks: uploadLinks as unknown as UploadLinkRepository,
			uploads: uploads as unknown as UploadRepository,
			transact: inTransaction(uploads as unknown as UploadRepository),
			storage: storage as unknown as FileStorage,
			failureLog: { warn: vi.fn() },
		};

		await expect(buildDiscardLinkUpload(dependencies)({ token: 'token', uploadId: UPLOAD_ID })).rejects.toThrow(
			NotFoundError,
		);
		expect(storage.deletePending).not.toHaveBeenCalled();
	});
});

// The work run at once, on the ports given: what the owner's transaction would hand it.
function inTransaction(uploads: UploadRepository): Transact<UploadDiscard> {
	return (_ownerId, work) => work({ uploads });
}
