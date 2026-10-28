import type { NodeId, NodeName, UserId } from '@archeion/shared';

import { InvalidMoveError, NotFoundError, RootFolderImmutableError } from '../../domain/errors';
import { isRootFolder, type Folder } from '../../domain/folders/folder';
import type { FolderRepository, FolderTransaction } from './folderRepository';

export type UpdateFolderInput = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
	readonly name?: NodeName;
	readonly parentId?: NodeId;
};

export type UpdateFolder = (input: UpdateFolderInput) => Promise<Folder>;

/**
 * Renames and/or moves a folder. The root stays where it is, and a folder never moves into
 * itself or one of its own descendants.
 */
export function buildUpdateFolder(folders: FolderRepository): UpdateFolder {
	return function updateFolder(input: UpdateFolderInput): Promise<Folder> {
		return folders.runExclusive(input.ownerId, (transaction) => applyUpdate(transaction, input));
	};
}

async function applyUpdate(transaction: FolderTransaction, input: UpdateFolderInput): Promise<Folder> {
	const folder = await transaction.findOwned(input.folderId);

	if (folder === null) {
		throw new NotFoundError('Folder not found');
	}

	if (isRootFolder(folder)) {
		throw new RootFolderImmutableError('The root folder cannot be renamed or moved');
	}

	const destinationId = input.parentId;
	const isMove = destinationId !== undefined && destinationId !== folder.parentId;

	if (isMove) {
		await assertValidDestination(transaction, folder.id, destinationId);
	}

	return transaction.update(folder.id, { name: input.name, parentId: input.parentId });
}

async function assertValidDestination(transaction: FolderTransaction, folderId: NodeId, destinationId: NodeId): Promise<void> {
	const destination = await transaction.findOwned(destinationId);

	if (destination === null) {
		throw new NotFoundError('Destination folder not found');
	}

	const isInsideItself = await transaction.isSelfOrDescendant(destinationId, folderId);

	if (isInsideItself) {
		throw new InvalidMoveError('A folder cannot move into itself or one of its subfolders');
	}
}
