import { NODE_KIND, type FolderColor, type NodeId } from '@archeion/shared';

import type { StorageKey } from '../nodes/storageKey';
import type { FolderTree, TreeNode } from './folderTree';

// Where the new ids and keys come from: random in the app, counting in a test.
export type CopyIdentities = {
	readonly newNodeId: () => NodeId;
	readonly newStorageKey: () => StorageKey;
};

export type PlannedFolder = {
	readonly kind: typeof NODE_KIND.folder;
	readonly id: NodeId;
	readonly parentId: NodeId;
	readonly name: string;
	readonly color: FolderColor | null;
};

// A copied file, pending under a key of its own until the worker copies the original object into it.
export type PlannedFile = {
	readonly kind: typeof NODE_KIND.file;
	readonly id: NodeId;
	readonly parentId: NodeId;
	readonly name: string;
	readonly sizeBytes: number;
	readonly contentType: string;
	readonly storageKey: StorageKey;
	readonly sourceStorageKey: StorageKey;
};

export type PlannedNode = PlannedFolder | PlannedFile;

export type FolderCopyPlan = {
	// Level by level, as the tree came: a node's parent is the copy or is written before it.
	readonly nodes: ReadonlyArray<PlannedNode>;
	// The files of `nodes`, one item of the copy's job each.
	readonly files: ReadonlyArray<PlannedFile>;
};

/**
 * What the copy of a folder writes under its new folder (`copyId`): each node of the tree, under the
 * copy of its parent and with its own name, which is free there since the new folder starts empty.
 */
export function planFolderCopy(tree: FolderTree, copyId: NodeId, identities: CopyIdentities): FolderCopyPlan {
	const copiedIds = new Map<NodeId, NodeId>([[tree.source.id, copyId]]);
	const nodes: Array<PlannedNode> = [];

	for (const node of tree.descendants) {
		const parentId = copiedIds.get(node.parentId);

		if (parentId === undefined) {
			throw new Error(`The copy of ${node.id} comes before its parent's`);
		}

		const planned = copyOf(node, parentId, identities);

		copiedIds.set(node.id, planned.id);
		nodes.push(planned);
	}

	return { nodes, files: nodes.filter(isPlannedFile) };
}

function copyOf(node: TreeNode, parentId: NodeId, identities: CopyIdentities): PlannedNode {
	const id = identities.newNodeId();

	if (node.kind === NODE_KIND.folder) {
		return { kind: NODE_KIND.folder, id, parentId, name: node.name, color: node.color };
	}

	const { name, sizeBytes, contentType, storageKey: sourceStorageKey } = node;

	return { kind: NODE_KIND.file, id, parentId, name, sizeBytes, contentType, storageKey: identities.newStorageKey(), sourceStorageKey };
}

function isPlannedFile(node: PlannedNode): node is PlannedFile {
	return node.kind === NODE_KIND.file;
}
