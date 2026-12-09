import type { NodeId, TrashBatchId, UserId } from '@archeion/shared';

import { NotFoundError, RootFolderImmutableError } from '../../domain/errors';
import type { Transact } from '../shared/transact';
import { endedLinkCount, recordEndedLinks } from './endedLinks';
import type { TrashedSubtree, TrashTransaction, TrashWithTrail } from './trashRepository';

export type MoveToTrashDependencies = {
	readonly transact: Transact<TrashWithTrail>;
};

export type TrashedVisible = TrashedSubtree & {
	readonly fromFolderId: NodeId;
};

export type MoveToTrashInput = {
	readonly ownerId: UserId;
	readonly nodeId: NodeId;
	readonly requestId: string;
};

export type TrashedItem = {
	readonly batchId: TrashBatchId;
	// What the person is told: those links stopped working, and a restore does not bring them back.
	readonly revokedLinkCount: number;
};

export type MoveToTrash = (input: MoveToTrashInput) => Promise<TrashedItem>;

/**
 * Nothing is deleted: the items count in the quota until the trash is emptied. Their links end, each one ended in the
 * security trail.
 */
export function buildMoveToTrash({ transact }: MoveToTrashDependencies): MoveToTrash {
	return async function moveToTrash(input: MoveToTrashInput): Promise<TrashedItem> {
		// In the same transaction: the trail never misses a link it ended.
		async function trashWithTrail({ lockedTrash, auditLog, events }: TrashWithTrail): Promise<TrashedVisible> {
			const trashed = await trashVisible(lockedTrash, input.nodeId);

			await recordEndedLinks(auditLog, {
				actorId: input.ownerId,
				requestId: input.requestId,
				ended: trashed.endedLinks,
			});
			await events.publish({
				type: 'items_trashed',
				ownerId: input.ownerId,
				nodeIds: [input.nodeId],
				fromFolderIds: [trashed.fromFolderId],
			});

			return trashed;
		}

		const trashed = await transact(input.ownerId, trashWithTrail);

		return { batchId: trashed.batchId, revokedLinkCount: endedLinkCount(trashed.endedLinks) };
	};
}

// Under the owner's lock; never the root.
export async function trashVisible(transaction: TrashTransaction, nodeId: NodeId): Promise<TrashedVisible> {
	const node = await transaction.findOwnedNode(nodeId);

	if (node === null) {
		throw new NotFoundError('Node not found');
	}

	// Only the root has no folder.
	const fromFolderId = node.parentId;

	if (fromFolderId === null) {
		throw new RootFolderImmutableError('The root folder cannot go to the trash');
	}

	return { ...(await transaction.trash(node.id)), fromFolderId };
}
