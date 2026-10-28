import type { NodeId, TrashBatchId, UserId } from '@archeion/shared';

import { NotFoundError, RootFolderImmutableError } from '../../domain/errors';
import { isRootFolder } from '../../domain/nodes/node';
import type { TrashRepository } from './trashRepository';

export type MoveToTrashInput = {
	readonly ownerId: UserId;
	readonly nodeId: NodeId;
};

export type MoveToTrash = (input: MoveToTrashInput) => Promise<TrashBatchId>;

/**
 * Sends a folder or a file, with everything inside it, to the trash. Nothing is deleted: the
 * items still count in the quota until the trash is emptied.
 */
export function buildMoveToTrash(trash: TrashRepository): MoveToTrash {
	return function moveToTrash(input: MoveToTrashInput): Promise<TrashBatchId> {
		return trash.runExclusive(input.ownerId, async (transaction) => {
			const node = await transaction.findVisibleNode(input.nodeId);

			if (node === null) {
				throw new NotFoundError('Node not found');
			}

			if (isRootFolder(node)) {
				throw new RootFolderImmutableError('The root folder cannot go to the trash');
			}

			return transaction.trash(node.id);
		});
	};
}
