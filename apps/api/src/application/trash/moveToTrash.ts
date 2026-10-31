import type { NodeId, TrashBatchId, UserId } from '@archeion/shared';

import { NotFoundError, RootFolderImmutableError } from '../../domain/errors';
import { isRootFolder } from '../../domain/nodes/node';
import type { NodeEventLog } from '../activity/nodeEventLog';
import type { TrashRepository } from './trashRepository';

export type MoveToTrashDependencies = {
	readonly trash: TrashRepository;
	readonly events: NodeEventLog;
};

export type MoveToTrashInput = {
	readonly ownerId: UserId;
	readonly nodeId: NodeId;
};

export type MoveToTrash = (input: MoveToTrashInput) => Promise<TrashBatchId>;

/**
 * Sends a folder or a file, with everything inside it, to the trash. Nothing is deleted: the
 * items still count in the quota until the trash is emptied.
 */
export function buildMoveToTrash({ trash, events }: MoveToTrashDependencies): MoveToTrash {
	return async function moveToTrash(input: MoveToTrashInput): Promise<TrashBatchId> {
		const batchId = await trash.runExclusive(input.ownerId, async (transaction) => {
			const node = await transaction.findVisibleNode(input.nodeId);

			if (node === null) {
				throw new NotFoundError('Node not found');
			}

			if (isRootFolder(node)) {
				throw new RootFolderImmutableError('The root folder cannot go to the trash');
			}

			return transaction.trash(node.id);
		});

		// Only the item sent: what was inside it went along, and its own history does not change.
		await events.record({ kind: 'trashed', ownerId: input.ownerId, nodeId: input.nodeId });

		return batchId;
	};
}
