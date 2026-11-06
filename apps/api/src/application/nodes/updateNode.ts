import { NODE_KIND, type NodeId, type NodeName, type UserId } from '@archeion/shared';

import { FileTypeNotAllowedError, InvalidMoveError, NotFoundError, RootFolderImmutableError } from '../../domain/errors';
import { keepsContentType } from '../../domain/files/contentCheck';
import { isRootFolder, type DriveNode } from '../../domain/nodes/node';
import type { NodeEventLog } from '../shared/nodeEventLog';
import type { NodeRepository, NodeTransaction } from './nodeRepository';

export type UpdateNodeInput = {
	readonly ownerId: UserId;
	readonly nodeId: NodeId;
	readonly name?: NodeName;
	readonly parentId?: NodeId;
};

export type UpdateNode = (input: UpdateNodeInput) => Promise<DriveNode>;

export type UpdateNodeDependencies = {
	readonly nodes: NodeRepository;
	readonly events: NodeEventLog;
};

export type NodeUpdate = {
	readonly before: DriveNode;
	readonly after: DriveNode;
};

/**
 * Renames and/or moves a folder or a file. The root stays where it is, a folder never moves into
 * itself or one of its own descendants, and a file keeps its content type.
 */
export function buildUpdateNode({ nodes, events }: UpdateNodeDependencies): UpdateNode {
	return async function updateNode(input: UpdateNodeInput): Promise<DriveNode> {
		const { before, after } = await nodes.runExclusive(input.ownerId, (transaction) => updateUnderLock(transaction, input));

		if (after.name !== before.name) {
			await events.record({ kind: 'renamed', ownerId: input.ownerId, nodeId: after.id, name: after.name });
		}

		const isMoved = after.parentId !== before.parentId && after.parentId !== null;

		if (isMoved) {
			await events.record({ kind: 'moved', ownerId: input.ownerId, nodeId: after.id, folderId: after.parentId });
		}

		return after;
	};
}

// Every rule of a rename or a move, under the owner's lock: a move of several items runs it for each.
export async function updateUnderLock(transaction: NodeTransaction, input: UpdateNodeInput): Promise<NodeUpdate> {
	const node = await transaction.findOwnedNode(input.nodeId);

	if (node === null) {
		throw new NotFoundError('Node not found');
	}

	if (isRootFolder(node)) {
		throw new RootFolderImmutableError('The root folder cannot be renamed or moved');
	}

	const isFileRenamedToOtherType = node.kind === NODE_KIND.file && input.name !== undefined && !keepsContentType(node, input.name);

	if (isFileRenamedToOtherType) {
		throw new FileTypeNotAllowedError('A file keeps an extension of its own content type');
	}

	const destinationId = input.parentId;
	const isMove = destinationId !== undefined && destinationId !== node.parentId;

	if (isMove) {
		await assertValidDestination(transaction, node, destinationId);
	}

	return { before: node, after: await transaction.update(node.id, { name: input.name, parentId: input.parentId }) };
}

async function assertValidDestination(transaction: NodeTransaction, node: DriveNode, destinationId: NodeId): Promise<void> {
	const destination = await transaction.findOwnedFolder(destinationId);

	if (destination === null) {
		throw new NotFoundError('Destination folder not found');
	}

	// Only a folder has descendants, so only a folder can be moved inside itself.
	const isInsideItself = node.kind === NODE_KIND.folder && (await transaction.isSelfOrDescendant(destinationId, node.id));

	if (isInsideItself) {
		throw new InvalidMoveError('A folder cannot move into itself or one of its subfolders');
	}
}
