import { describe, expect, it } from 'vitest';

import { nodeIdSchema, ruleIdSchema, userIdSchema } from '@archeion/shared';

import type { Folder, StoredFile } from '../../domain/nodes/node';
import { storageKeySchema } from '../../domain/nodes/storageKey';
import type { NodeRepository, NodeTransaction } from '../nodes/nodeRepository';
import type { DomainEvent, EventPublisher } from '../shared/domainEvents';
import type { Transact } from '../shared/transact';
import { buildOrganizeUpload, type RuleMove } from './organizeUpload';
import type { RuleRepository, RuleView } from './ruleRepository';

const OWNER = userIdSchema.parse('01900000-0000-7000-8000-0000000000aa');
const ROOT_ID = nodeIdSchema.parse('01900000-0000-7000-8000-000000000001');
const CONTRACTS_ID = nodeIdSchema.parse('01900000-0000-7000-8000-000000000002');
const CREATED_AT = new Date('2026-11-05T10:00:00Z');

const ROOT: Folder = {
	kind: 'folder',
	id: ROOT_ID,
	ownerId: OWNER,
	name: '',
	parentId: null,
	color: null,
	createdAt: CREATED_AT,
	updatedAt: CREATED_AT,
	starredAt: null,
};
const CONTRACTS: Folder = { ...ROOT, id: CONTRACTS_ID, name: 'Contratos', parentId: ROOT_ID };
const UPLOADED: StoredFile = {
	kind: 'file',
	id: nodeIdSchema.parse('01900000-0000-7000-8000-000000000003'),
	ownerId: OWNER,
	name: 'contrato.pdf',
	parentId: ROOT_ID,
	sizeBytes: 1536,
	contentType: 'application/pdf',
	storageKey: storageKeySchema.parse('01900000-0000-7000-8000-0000000000ff'),
	createdAt: CREATED_AT,
	updatedAt: CREATED_AT,
	starredAt: null,
};
const RULE: RuleView = {
	id: ruleIdSchema.parse('01900000-0000-7000-8000-0000000000b1'),
	nameContains: 'contrato',
	fileType: null,
	destinationId: CONTRACTS_ID,
	isEnabled: true,
	destination: { id: CONTRACTS_ID, name: 'Contratos', isRoot: false },
	appliedCount: 0,
	createdAt: CREATED_AT,
};

type Drive = {
	// What the transaction finds once it holds the owner's lock.
	readonly visibleUnderLock: ReadonlyArray<Folder | StoredFile>;
};

function notUsed(): never {
	throw new Error('Not used by organizing an upload');
}

function organizeIn(drive: Drive): {
	readonly organize: ReturnType<typeof buildOrganizeUpload>;
	readonly events: DomainEvent[];
	readonly moves: string[];
} {
	const events: DomainEvent[] = [];
	const moves: string[] = [];
	const transaction: NodeTransaction = {
		findOwnedNode: (nodeId) => Promise.resolve(drive.visibleUnderLock.find((node) => node.id === nodeId) ?? null),
		findOwnedFolder: (folderId) =>
			Promise.resolve(drive.visibleUnderLock.find((node): node is Folder => node.kind === 'folder' && node.id === folderId) ?? null),
		isSelfOrDescendant: notUsed,
		update: (nodeId, changes) => {
			moves.push(`${nodeId} -> ${String(changes.parentId)}`);

			return Promise.resolve({ ...UPLOADED, parentId: changes.parentId ?? UPLOADED.parentId });
		},
	};
	const nodes: NodeRepository = {
		findOwnedFolder: (_ownerId, folderId) => Promise.resolve(folderId === ROOT_ID ? ROOT : null),
		findOwnedFile: notUsed,
		findOwnedTrashedFile: notUsed,
		findOwnedNode: notUsed,
		findOwnedNodes: notUsed,
		findTakenNames: notUsed,
		createFolder: notUsed,
		listChildren: notUsed,
		listAncestry: notUsed,
		setStarred: notUsed,
		setManyStarred: notUsed,
		setFolderColor: notUsed,
		runExclusive: (_ownerId, work) => work(transaction),
	};
	const rules: RuleRepository = {
		list: () => Promise.resolve([RULE]),
		create: notUsed,
		update: notUsed,
		move: notUsed,
		listRootFiles: notUsed,
		remove: notUsed,
		recordApplied: () => Promise.resolve(),
	};
	const publisher: EventPublisher = {
		publish: (event) => {
			events.push(event);

			return Promise.resolve();
		},
	};
	const transact: Transact<RuleMove> = (_ownerId, work) => work({ nodes, rules, events: publisher });

	return { organize: buildOrganizeUpload({ rules, nodes, transact }), events, moves };
}

describe('organizeUpload', () => {
	it('moves a new file the way its rule says', async () => {
		const { organize, events, moves } = organizeIn({ visibleUnderLock: [ROOT, CONTRACTS, UPLOADED] });
		const organized = await organize({ ownerId: OWNER, file: UPLOADED });

		expect(organized.parentId).toBe(CONTRACTS_ID);
		expect(moves).toEqual([`${UPLOADED.id} -> ${CONTRACTS_ID}`]);
		expect(events).toMatchObject([{ type: 'items_moved', nodeIds: [UPLOADED.id], fromFolderIds: [ROOT_ID], toFolderId: CONTRACTS_ID }]);
	});

	it('leaves the file where it is when the destination went to the trash after the rules were read', async () => {
		const { organize, events, moves } = organizeIn({ visibleUnderLock: [ROOT, UPLOADED] });
		const organized = await organize({ ownerId: OWNER, file: UPLOADED });

		expect(organized).toBe(UPLOADED);
		expect(moves).toEqual([]);
		expect(events).toEqual([]);
	});

	it('leaves alone a file that went to the trash itself in the meantime', async () => {
		const { organize, moves } = organizeIn({ visibleUnderLock: [ROOT, CONTRACTS] });

		await organize({ ownerId: OWNER, file: UPLOADED });

		expect(moves).toEqual([]);
	});
});
