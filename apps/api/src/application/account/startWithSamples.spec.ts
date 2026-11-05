import { describe, expect, it } from 'vitest';

import { nodeIdSchema, nodeNameSchema, trashBatchIdSchema, userIdSchema } from '@archeion/shared';

import type { Folder } from '../../domain/nodes/node';
import type { CreateFolder } from '../folders/createFolder';
import type { MoveToTrash, MoveToTrashInput } from '../trash/moveToTrash';
import { buildStartWithSamples, type SampleDrive, type StartWithSamplesInput } from './startWithSamples';

const OWNER = userIdSchema.parse('01900000-0000-7000-8000-0000000000aa');
const ROOT_ID = nodeIdSchema.parse('01900000-0000-7000-8000-000000000001');
const CREATED_AT = new Date('2026-11-05T10:00:00Z');
const SAMPLES: Folder = {
	kind: 'folder',
	id: nodeIdSchema.parse('01900000-0000-7000-8000-000000000002'),
	ownerId: OWNER,
	name: 'Exemplos',
	parentId: ROOT_ID,
	color: null,
	createdAt: CREATED_AT,
	updatedAt: CREATED_AT,
	starredAt: null,
};
const INPUT: StartWithSamplesInput = { ownerId: OWNER, rootFolderId: ROOT_ID, folderName: nodeNameSchema.parse('Exemplos'), requestId: 'request-1' };

type Run = {
	readonly trashed: ReadonlyArray<MoveToTrashInput>;
	readonly outcome: Promise<Folder>;
};

function run(samples: SampleDrive): Run {
	const trashed: MoveToTrashInput[] = [];
	const createFolder: CreateFolder = () => Promise.resolve(SAMPLES);

	function moveToTrash(input: MoveToTrashInput): ReturnType<MoveToTrash> {
		trashed.push(input);

		return Promise.resolve(trashBatchIdSchema.parse('01900000-0000-7000-8000-0000000000b1'));
	}

	const startWithSamples = buildStartWithSamples({ createFolder, moveToTrash, samples });

	return { trashed, outcome: startWithSamples(INPUT) };
}

describe('startWithSamples', () => {
	it('gives the folder once every sample is written, and trashes nothing', async () => {
		const { trashed, outcome } = run({ write: () => Promise.resolve() });

		expect(await outcome).toEqual(SAMPLES);
		expect(trashed).toEqual([]);
	});

	it('sends a half-written folder to the trash and tells the failure, so trying again starts clean', async () => {
		const storageDown = new Error('Storage refused foto.png: 503');
		const { trashed, outcome } = run({ write: () => Promise.reject(storageDown) });

		await expect(outcome).rejects.toBe(storageDown);
		expect(trashed).toEqual([{ ownerId: OWNER, nodeId: SAMPLES.id, requestId: 'request-1' }]);
	});
});
