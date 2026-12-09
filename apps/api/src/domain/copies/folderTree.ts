import { NODE_KIND, type NodeId } from '@archeion/shared';

import { CopyTooLargeError, RootFolderImmutableError } from '../errors';
import type { Folder, StoredFile } from '../nodes/node';

/** As it stands: the folder and what the drive shows under it (subfolders, and ready files outside the trash). */
export type FolderTree = {
	readonly source: SourceFolder;
	// Level by level: a node's parent is the source or comes before it.
	readonly descendants: ReadonlyArray<TreeNode>;
};

export type SourceFolder = Pick<Folder, 'id' | 'parentId' | 'name' | 'color'>;

export type TreeFolder = Pick<Folder, 'kind' | 'id' | 'name' | 'color'> & {
	readonly parentId: NodeId;
};

export type TreeFile = Pick<
	StoredFile,
	'kind' | 'id' | 'parentId' | 'name' | 'sizeBytes' | 'storageKey' | 'contentType'
>;

export type TreeNode = TreeFolder | TreeFile;

/** Beside the folder. The root folder has none, and is never copied. */
export function copyDestination(tree: FolderTree): NodeId {
	if (tree.source.parentId === null) {
		throw new RootFolderImmutableError('The root folder cannot be copied');
	}

	return tree.source.parentId;
}

/** The folder itself is not counted: the limit is on what it holds. */
export function assertWithinItemLimit(tree: FolderTree, maxItems: number): void {
	if (tree.descendants.length > maxItems) {
		throw new CopyTooLargeError(`The folder holds more than ${String(maxItems)} items`);
	}
}

// The new folder and each item in it.
export function copiedItemCount(tree: FolderTree): number {
	return tree.descendants.length + 1;
}

export function copiedBytes(tree: FolderTree): number {
	return tree.descendants.reduce((total, node) => total + bytesOf(node), 0);
}

function bytesOf(node: TreeNode): number {
	return node.kind === NODE_KIND.file ? node.sizeBytes : 0;
}
