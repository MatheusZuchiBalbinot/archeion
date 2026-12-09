import { describe, expect, it } from 'vitest';

import {
	COPY_JOB_STATUS,
	copyJobIdSchema,
	nodeIdSchema,
	userIdSchema,
	type CopyJob,
	type NodeId,
} from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import type { CopyIdentities } from '../../domain/copies/folderCopyPlan';
import type { FolderTree, TreeNode } from '../../domain/copies/folderTree';
import { CopyTooLargeError, NotFoundError, QuotaExceededError, RootFolderImmutableError } from '../../domain/errors';
import type { Folder } from '../../domain/nodes/node';
import { storageKeySchema } from '../../domain/nodes/storageKey';
import type { DomainEvent } from '../shared/domainEvents';
import type { OwnedFolder } from '../shared/ownedTarget';
import type { ItemReservation, ReservationOutcome, ReservationRefusal } from '../shared/usageReservations';
import { buildCopyFolder, type CopyFolderDependencies, type CopyFolderPorts } from './copyFolder';
import type { CopySettings } from './copyPolicy';
import type { NewFolder, PlannedNodes } from './copyPorts';

type Drive = {
	readonly tree: FolderTree | null;
	readonly takenNames?: ReadonlyArray<string>;
	readonly refusal?: ReservationRefusal;
};

type Recorded = {
	readonly steps: Array<string>;
	readonly reservations: Array<ItemReservation>;
	readonly folders: Array<NewFolder>;
	readonly planned: Array<PlannedNodes>;
	readonly events: Array<DomainEvent>;
};

const OWNER_ID = userIdSchema.parse('01900000-0000-7000-8000-000000000001');
const PARENT_ID = nodeIdOf(1);
const TRIP_ID = nodeIdOf(2);
const PHOTOS_ID = nodeIdOf(3);
const COPY_ID = nodeIdOf(90);
const JOB_ID = copyJobIdSchema.parse('01900000-0000-7000-8000-0000000000aa');
const SETTINGS: CopySettings = { itemLimit: 100, quotaBytes: 1_000, maxFolderItems: 3, pendingExpiresInSeconds: 60 };
const COMMAND: OwnedFolder = { ownerId: OWNER_ID, folderId: TRIP_ID };

describe('copyFolder', () => {
	it('reserves first, then writes the folder, its job, its nodes and their items, and tells of the copy last', async () => {
		const { copyFolder, recorded } = copierOf({
			tree: tripTree([subfolder(PHOTOS_ID, TRIP_ID), file(nodeIdOf(4), PHOTOS_ID, 40)]),
		});

		await copyFolder(COMMAND);

		expect(recorded.steps).toEqual([
			'transact',
			'readFolderTree',
			'reserve',
			'isNameTaken',
			'insertFolder',
			'create',
			'insertNodes',
			'addItems',
			'publish',
		]);
	});

	it('reserves a slot for the new folder and each item in it, and the bytes of its files', async () => {
		const descendants = [
			subfolder(PHOTOS_ID, TRIP_ID),
			file(nodeIdOf(4), PHOTOS_ID, 40),
			file(nodeIdOf(5), TRIP_ID, 2),
		];
		const { copyFolder, recorded } = copierOf({ tree: tripTree(descendants) });

		await copyFolder(COMMAND);

		expect(recorded.reservations).toEqual([
			{ ownerId: OWNER_ID, itemLimit: 100, quotaBytes: 1_000, items: 4, sizeBytes: 42 },
		]);
	});

	it('names the copy after the first free name beside the original, and keeps its color', async () => {
		const { copyFolder, recorded } = copierOf({ tree: tripTree([]), takenNames: ['viagem', 'viagem (2)'] });

		const { folder } = await copyFolder(COMMAND);

		expect(folder.name).toBe('Viagem (3)');
		expect(recorded.folders).toEqual([{ ownerId: OWNER_ID, parentId: PARENT_ID, name: 'Viagem (3)', color: 'green' }]);
	});

	it('writes the nodes pending for as long as the settings say, under the new folder', async () => {
		const { copyFolder, recorded } = copierOf({ tree: tripTree([file(nodeIdOf(4), TRIP_ID, 40)]) });

		await copyFolder(COMMAND);

		expect(recorded.planned).toHaveLength(1);
		expect(recorded.planned[0]).toMatchObject({ ownerId: OWNER_ID, expiresInSeconds: 60 });
		expect(recorded.planned[0]?.nodes.map((node) => node.parentId)).toEqual([COPY_ID]);
	});

	it('tells of the copy with its folder and its job', async () => {
		const { copyFolder, recorded } = copierOf({ tree: tripTree([]) });

		await copyFolder(COMMAND);

		expect(recorded.events).toEqual([
			{
				type: 'item_copied',
				ownerId: OWNER_ID,
				nodeId: COPY_ID,
				folderId: PARENT_ID,
				name: 'Viagem (2)',
				copyJobId: JOB_ID,
			},
		]);
	});

	it('refuses a folder that is not the owner’s, and writes nothing', async () => {
		const { copyFolder, recorded } = copierOf({ tree: null });

		await expect(copyFolder(COMMAND)).rejects.toBeInstanceOf(NotFoundError);
		expect(recorded.steps).toEqual(['transact', 'readFolderTree']);
	});

	it('refuses the root folder, and writes nothing', async () => {
		const root: FolderTree = {
			source: { id: TRIP_ID, parentId: null, name: 'Meu drive', color: null },
			descendants: [],
		};
		const { copyFolder, recorded } = copierOf({ tree: root });

		await expect(copyFolder(COMMAND)).rejects.toBeInstanceOf(RootFolderImmutableError);
		expect(recorded.steps).toEqual(['transact', 'readFolderTree']);
	});

	it('refuses as too large a root folder holding more than one copy takes', async () => {
		const descendants = [
			file(nodeIdOf(4), TRIP_ID, 1),
			file(nodeIdOf(5), TRIP_ID, 1),
			file(nodeIdOf(6), TRIP_ID, 1),
			file(nodeIdOf(7), TRIP_ID, 1),
		];
		const root: FolderTree = { source: { id: TRIP_ID, parentId: null, name: 'Meu drive', color: null }, descendants };
		const { copyFolder } = copierOf({ tree: root });

		await expect(copyFolder(COMMAND)).rejects.toBeInstanceOf(CopyTooLargeError);
	});

	it('refuses a folder holding more than one copy takes, and writes nothing', async () => {
		const descendants = [
			file(nodeIdOf(4), TRIP_ID, 1),
			file(nodeIdOf(5), TRIP_ID, 1),
			file(nodeIdOf(6), TRIP_ID, 1),
			file(nodeIdOf(7), TRIP_ID, 1),
		];
		const { copyFolder, recorded } = copierOf({ tree: tripTree(descendants) });

		await expect(copyFolder(COMMAND)).rejects.toBeInstanceOf(CopyTooLargeError);
		expect(recorded.steps).toEqual(['transact', 'readFolderTree']);
	});

	it('writes nothing past the account’s limits', async () => {
		const refusal: ReservationRefusal = { status: STATUS.quotaExceeded };
		const { copyFolder, recorded } = copierOf({ tree: tripTree([file(nodeIdOf(4), TRIP_ID, 40)]), refusal });

		await expect(copyFolder(COMMAND)).rejects.toBeInstanceOf(QuotaExceededError);
		expect(recorded.steps).toEqual(['transact', 'readFolderTree', 'reserve']);
	});
});

// The use case over ports that record what it asked of them, in a transaction that only notes it ran.
function copierOf(drive: Drive) {
	const recorded: Recorded = { steps: [], reservations: [], folders: [], planned: [], events: [] };
	const takenNames = new Set(drive.takenNames ?? []);
	const job: CopyJob = { id: JOB_ID, status: COPY_JOB_STATUS.copying, totalFiles: 0, copiedFiles: 0, failedFiles: 0 };
	const ports: CopyFolderPorts = {
		copyNodes: {
			findCopyableFile: () => Promise.reject(new Error('A folder copy reads no single file')),
			readFolderTree: () => step('readFolderTree', drive.tree),
			isNameTaken: (_place, name) => step('isNameTaken', takenNames.has(name.toLowerCase())),
			insertFolder: (folder) => step('insertFolder', folderOf(folder), () => recorded.folders.push(folder)),
			insertNodes: (planned) => step('insertNodes', undefined, () => recorded.planned.push(planned)),
		},
		copyJobs: {
			create: (_ownerId, totalFiles) => step('create', { ...job, totalFiles }),
			addItems: () => step('addItems', undefined),
		},
		reservations: {
			reserve: (reservation) => step('reserve', outcomeOf(reservation)),
		},
		events: { publish: (event) => step('publish', undefined, () => recorded.events.push(event)) },
	};
	const transact: CopyFolderDependencies['transact'] = (_ownerId, work) =>
		step('transact', null).then(() => work(ports));
	const copyFolder = buildCopyFolder({ transact, identities: countingIdentities(), settings: SETTINGS });

	return { copyFolder, recorded };

	function outcomeOf(reservation: ItemReservation): ReservationOutcome {
		recorded.reservations.push(reservation);

		return drive.refusal ?? { status: STATUS.reserved };
	}

	function step<T>(name: string, result: T, effect?: () => unknown): Promise<T> {
		recorded.steps.push(name);
		effect?.();

		return Promise.resolve(result);
	}
}

function folderOf({ ownerId, parentId, name, color }: NewFolder): Folder {
	const now = new Date();

	return {
		kind: 'folder',
		id: COPY_ID,
		ownerId,
		parentId,
		name,
		color,
		createdAt: now,
		updatedAt: now,
		starredAt: null,
	};
}

function tripTree(descendants: ReadonlyArray<TreeNode>): FolderTree {
	return { source: { id: TRIP_ID, parentId: PARENT_ID, name: 'Viagem', color: 'green' }, descendants };
}

function subfolder(id: NodeId, parentId: NodeId): TreeNode {
	return { kind: 'folder', id, parentId, name: 'Fotos', color: null };
}

function file(id: NodeId, parentId: NodeId, sizeBytes: number): TreeNode {
	return {
		kind: 'file',
		id,
		parentId,
		name: `arquivo-${id.slice(-2)}.pdf`,
		sizeBytes,
		contentType: 'application/pdf',
		storageKey: storageKeySchema.parse(id),
	};
}

function countingIdentities(): CopyIdentities {
	let next = 100;

	return {
		newNodeId: () => nodeIdOf(next++),
		newStorageKey: () => storageKeySchema.parse(nodeIdOf(next++)),
	};
}

function nodeIdOf(index: number): NodeId {
	return nodeIdSchema.parse(`01900000-0000-7000-8000-${String(index).padStart(12, '0')}`);
}
