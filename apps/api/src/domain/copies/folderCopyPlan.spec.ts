import { describe, expect, it } from 'vitest';

import { nodeIdSchema, type NodeId } from '@archeion/shared';

import { storageKeySchema, type StorageKey } from '../nodes/storageKey';
import { planFolderCopy, type CopyIdentities } from './folderCopyPlan';
import type { FolderTree, TreeNode } from './folderTree';

const ROOT_ID = nodeIdOf(1);
const TRIP_ID = nodeIdOf(2);
const PHOTOS_ID = nodeIdOf(3);
const BEACH_ID = nodeIdOf(4);
const PLAN_ID = nodeIdOf(5);
const COPY_ID = nodeIdOf(9);
const SOURCE_KEY = storageKeyOf(1);

describe('the plan of a folder copy', () => {
	it('puts each copied node under the copy of its parent, in the order it came', () => {
		const plan = planFolderCopy(
			treeOf([subfolder(PHOTOS_ID, TRIP_ID), file(BEACH_ID, PHOTOS_ID), file(PLAN_ID, TRIP_ID)]),
			COPY_ID,
			countingIdentities(),
		);

		expect(plan.nodes.map((node) => [node.name, node.parentId])).toEqual([
			['Fotos', COPY_ID],
			['praia.png', plan.nodes[0]?.id],
			['roteiro.pdf', COPY_ID],
		]);
	});

	it('gives each copied file a key of its own and an item that copies the original object, and no item to a folder', () => {
		const plan = planFolderCopy(
			treeOf([subfolder(PHOTOS_ID, TRIP_ID), file(BEACH_ID, PHOTOS_ID)]),
			COPY_ID,
			countingIdentities(),
		);

		expect(plan.files).toHaveLength(1);
		expect(plan.files[0]).toMatchObject({
			name: 'praia.png',
			sourceStorageKey: SOURCE_KEY,
			sizeBytes: 64,
			contentType: 'image/png',
		});
		expect(plan.files[0]?.storageKey).not.toBe(SOURCE_KEY);
	});

	it('keeps the color of a subfolder and the name of every node', () => {
		const painted: TreeNode = { kind: 'folder', id: PHOTOS_ID, parentId: TRIP_ID, name: 'Fotos', color: 'green' };
		const plan = planFolderCopy(treeOf([painted]), COPY_ID, countingIdentities());

		expect(plan.nodes[0]).toMatchObject({ kind: 'folder', name: 'Fotos', color: 'green' });
	});

	it('refuses a node that comes before its parent', () => {
		const tree = treeOf([file(BEACH_ID, PHOTOS_ID), subfolder(PHOTOS_ID, TRIP_ID)]);

		expect(() => planFolderCopy(tree, COPY_ID, countingIdentities())).toThrow(/before its parent/);
	});
});

function treeOf(descendants: ReadonlyArray<TreeNode>): FolderTree {
	return { source: { id: TRIP_ID, parentId: ROOT_ID, name: 'Viagem', color: null }, descendants };
}

function subfolder(id: NodeId, parentId: NodeId): TreeNode {
	return { kind: 'folder', id, parentId, name: 'Fotos', color: null };
}

function file(id: NodeId, parentId: NodeId): TreeNode {
	const isPhoto = id === BEACH_ID;
	const name = isPhoto ? 'praia.png' : 'roteiro.pdf';
	const contentType = isPhoto ? 'image/png' : 'application/pdf';

	return { kind: 'file', id, parentId, name, sizeBytes: 64, storageKey: SOURCE_KEY, contentType };
}

// Ids and keys in sequence, so a test can tell each new one apart from the originals.
function countingIdentities(): CopyIdentities {
	let next = 100;

	function take(): number {
		next += 1;

		return next;
	}

	return { newNodeId: () => nodeIdOf(take()), newStorageKey: () => storageKeyOf(take()) };
}

function nodeIdOf(index: number): NodeId {
	return nodeIdSchema.parse(`01900000-0000-7000-8000-${String(index).padStart(12, '0')}`);
}

function storageKeyOf(index: number): StorageKey {
	return storageKeySchema.parse(`01900000-0000-7000-9000-${String(index).padStart(12, '0')}`);
}
