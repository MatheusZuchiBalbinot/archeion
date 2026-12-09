import { describe, expect, it, vi } from 'vitest';

import { nodeIdSchema, nodeNameSchema, trashBatchIdSchema, userIdSchema } from '@archeion/shared';

import type { Folder } from '../../domain/nodes/node';
import type { DeleteFromTrash } from '../trash/deleteFromTrash';
import type { MoveToTrash } from '../trash/moveToTrash';
import { type SampleDrive } from './sampleDrive';
import { buildStartWithSamples } from './startWithSamples';

const OWNER_ID = userIdSchema.parse('01900000-0000-7000-8000-000000000001');
const ROOT_ID = nodeIdSchema.parse('01900000-0000-7000-8000-000000000002');
const FOLDER_ID = nodeIdSchema.parse('01900000-0000-7000-8000-000000000003');
const BATCH_ID = trashBatchIdSchema.parse('01900000-0000-7000-8000-000000000004');
const NOW = new Date('2026-11-05T12:00:00Z');
const SAMPLES_FOLDER: Folder = {
	kind: 'folder',
	id: FOLDER_ID,
	ownerId: OWNER_ID,
	parentId: ROOT_ID,
	name: 'Exemplos',
	createdAt: NOW,
	updatedAt: NOW,
	starredAt: null,
	color: null,
};
const INPUT = {
	ownerId: OWNER_ID,
	rootFolderId: ROOT_ID,
	folderName: nodeNameSchema.parse('Exemplos'),
	requestId: 'request-1',
};

describe('startWithSamples', () => {
	it('deletes a half-written samples folder for good, so it neither holds its name nor counts on the quota', async () => {
		const failure = new Error('an upload failed');
		const samples: SampleDrive = { write: () => Promise.reject(failure) };
		const moveToTrash = vi.fn<MoveToTrash>().mockResolvedValue({ batchId: BATCH_ID, revokedLinkCount: 0 });
		const deleteFromTrash = vi.fn<DeleteFromTrash>().mockResolvedValue({ removedItems: 3 });
		const createFolder = vi.fn().mockResolvedValue(SAMPLES_FOLDER);
		const startWithSamples = buildStartWithSamples({ createFolder, moveToTrash, deleteFromTrash, samples });

		await expect(startWithSamples(INPUT)).rejects.toBe(failure);
		expect(moveToTrash).toHaveBeenCalledWith({ ownerId: OWNER_ID, nodeId: FOLDER_ID, requestId: 'request-1' });
		expect(deleteFromTrash).toHaveBeenCalledWith({ ownerId: OWNER_ID, batchIds: [BATCH_ID], requestId: 'request-1' });
	});
});
