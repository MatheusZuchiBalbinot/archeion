import { describe, expect, it } from 'vitest';

import { nodeIdSchema, type NodeId } from '@archeion/shared';

import { CopyTooLargeError, RootFolderImmutableError } from '../errors';
import { storageKeySchema } from '../nodes/storageKey';
import {
	assertWithinItemLimit,
	copiedBytes,
	copiedItemCount,
	copyDestination,
	type FolderTree,
	type TreeNode,
} from './folderTree';

const ROOT_ID = nodeIdOf(1);
const TRIP_ID = nodeIdOf(2);
const PHOTOS_ID = nodeIdOf(3);

describe('the tree of a folder to copy', () => {
	it('is copied beside the folder, into the folder that holds it', () => {
		expect(copyDestination(treeOf([]))).toBe(ROOT_ID);
	});

	it('refuses the root folder, which no folder holds', () => {
		const rootTree: FolderTree = { source: { id: ROOT_ID, parentId: null, name: '', color: null }, descendants: [] };

		expect(() => copyDestination(rootTree)).toThrow(RootFolderImmutableError);
	});

	it('takes up to the most items one copy takes, counting what the folder holds and not the folder', () => {
		const descendants = [subfolder(PHOTOS_ID, TRIP_ID), file(nodeIdOf(4), PHOTOS_ID, 10)];

		expect(() => assertWithinItemLimit(treeOf(descendants), 2)).not.toThrow();
		expect(() => assertWithinItemLimit(treeOf(descendants), 1)).toThrow(CopyTooLargeError);
	});

	it('reserves a slot for the folder and each item in it, and the bytes of its files', () => {
		const tree = treeOf([
			subfolder(PHOTOS_ID, TRIP_ID),
			file(nodeIdOf(4), PHOTOS_ID, 10),
			file(nodeIdOf(5), TRIP_ID, 32),
		]);

		expect(copiedItemCount(tree)).toBe(4);
		expect(copiedBytes(tree)).toBe(42);
	});
});

function treeOf(descendants: ReadonlyArray<TreeNode>): FolderTree {
	return { source: { id: TRIP_ID, parentId: ROOT_ID, name: 'Viagem', color: 'blue' }, descendants };
}

function subfolder(id: NodeId, parentId: NodeId): TreeNode {
	return { kind: 'folder', id, parentId, name: `Pasta ${id.slice(-1)}`, color: null };
}

function file(id: NodeId, parentId: NodeId, sizeBytes: number): TreeNode {
	const storageKey = storageKeySchema.parse('01900000-0000-7000-8000-0000000000f1');

	return {
		kind: 'file',
		id,
		parentId,
		name: `arquivo ${id.slice(-1)}.pdf`,
		sizeBytes,
		storageKey,
		contentType: 'application/pdf',
	};
}

function nodeIdOf(index: number): NodeId {
	return nodeIdSchema.parse(`01900000-0000-7000-8000-00000000000${String(index)}`);
}
