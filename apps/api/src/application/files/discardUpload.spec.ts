import { describe, expect, it, vi } from 'vitest';

import { nodeIdSchema, userIdSchema } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import { newStorageKey } from '../../domain/nodes/storageKey';
import type { Transact } from '../shared/transact';
import { buildDiscardUpload, type UploadDiscard } from './discardUpload';
import type { FileStorage } from './fileStorage';
import type { UploadRecord, UploadRepository } from './uploadRepository';

const OWNER_ID = userIdSchema.parse('0193a7a0-0000-7000-8000-000000000001');
const UPLOAD_ID = nodeIdSchema.parse('0193a7a0-0000-7000-8000-000000000002');

describe('discardUpload', () => {
	// The completion can land between finding the upload pending and deleting it: the file it made
	// stays, and the person hears the upload is no longer there to cancel.
	it('answers not found, and leaves storage alone, when the upload completed while it was canceled', async () => {
		const pending = {
			status: 'pending',
			id: UPLOAD_ID,
			parentId: UPLOAD_ID,
			name: 'notas.txt',
			sizeBytes: 10,
			storageKey: newStorageKey(),
			expiresAt: new Date(),
		} satisfies UploadRecord;
		const uploads = { findOwned: vi.fn().mockResolvedValue(pending), discard: vi.fn().mockResolvedValue(false) };
		const storage = { deletePending: vi.fn() };
		const failureLog = { warn: vi.fn() };
		const dependencies = {
			uploads: uploads as unknown as UploadRepository,
			transact: inTransaction(uploads as unknown as UploadRepository),
			storage: storage as unknown as FileStorage,
			failureLog,
		};

		await expect(buildDiscardUpload(dependencies)({ ownerId: OWNER_ID, uploadId: UPLOAD_ID })).rejects.toThrow(
			NotFoundError,
		);
		expect(storage.deletePending).not.toHaveBeenCalled();
	});
});

// The work run at once, on the ports given: what the owner's transaction would hand it.
function inTransaction(uploads: UploadRepository): Transact<UploadDiscard> {
	return (_ownerId, work) => work({ uploads });
}
