import type { NodeId, NodeName, UserId } from '@archeion/shared';

import { FileTypeNotAllowedError, InvalidMoveError, NotFoundError, RootFolderImmutableError } from '../../domain/errors';
import { keepsContentType } from '../../domain/files/contentCheck';
import { isRootFolder, type DriveNode } from '../../domain/nodes/node';
import type { NodeRepository, NodeTransaction } from './nodeRepository';

export type UpdateNodeInput = {
	readonly ownerId: UserId;
	readonly nodeId: NodeId;
	readonly name?: NodeName;
	readonly parentId?: NodeId;
};

export type UpdateNode = (input: UpdateNodeInput) => Promise<DriveNode>;

/**
 * Renames and/or moves a folder or a file. The root stays where it is, a folder never moves into
 * itself or one of its own descendants, and a file keeps its content type.
 */
export function buildUpdateNode(nodes: NodeRepository): UpdateNode {
	return function updateNode(input: UpdateNodeInput): Promise<DriveNode> {
		return nodes.runExclusive(input.ownerId, (transaction) => applyUpdate(transaction, input));
	};
}

async function applyUpdate(transaction: NodeTransaction, input: UpdateNodeInput): Promise<DriveNode> {
	const node = await transaction.findOwnedNode(input.nodeId);

	if (node === null) {
		throw new NotFoundError('Node not found');
	}

	if (isRootFolder(node)) {
		throw new RootFolderImmutableError('The root folder cannot be renamed or moved');
	}

	const isFileRenamedToOtherType = node.kind === 'file' && input.name !== undefined && !keepsContentType(node, input.name);

	if (isFileRenamedToOtherType) {
		throw new FileTypeNotAllowedError('A file keeps an extension of its own content type');
	}

	const destinationId = input.parentId;
	const isMove = destinationId !== undefined && destinationId !== node.parentId;

	if (isMove) {
		await assertValidDestination(transaction, node, destinationId);
	}

	return transaction.update(node.id, { name: input.name, parentId: input.parentId });
}

async function assertValidDestination(transaction: NodeTransaction, node: DriveNode, destinationId: NodeId): Promise<void> {
	const destination = await transaction.findOwnedFolder(destinationId);

	if (destination === null) {
		throw new NotFoundError('Destination folder not found');
	}

	// Only a folder has descendants, so only a folder can be moved inside itself.
	const isInsideItself = node.kind === 'folder' && (await transaction.isSelfOrDescendant(destinationId, node.id));

	if (isInsideItself) {
		throw new InvalidMoveError('A folder cannot move into itself or one of its subfolders');
	}
}
