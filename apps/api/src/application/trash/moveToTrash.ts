import type { NodeId, TrashBatchId, UserId } from '@archeion/shared';

import { NotFoundError, RootFolderImmutableError } from '../../domain/errors';
import { isRootFolder } from '../../domain/nodes/node';
import type { NodeEventLog } from '../shared/nodeEventLog';
import type { Transact } from '../shared/transact';
import { endedLinkCount, recordEndedLinks } from './endedLinks';
import type { TrashedSubtree, TrashTransaction, TrashWithTrail } from './trashRepository';

export type MoveToTrashDependencies = {
	readonly transact: Transact<TrashWithTrail>;
	readonly events: NodeEventLog;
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
 * Sends a folder or a file, with everything inside it, to the trash. Nothing is deleted: the
 * items still count in the quota until the trash is emptied. Their links end, and each one ended
 * goes to the security trail.
 */
export function buildMoveToTrash({ transact, events }: MoveToTrashDependencies): MoveToTrash {
	return async function moveToTrash(input: MoveToTrashInput): Promise<TrashedItem> {
		// The links it ends go to the trail in the same transaction: the trail never misses one.
		async function trashWithTrail({ trash, auditLog }: TrashWithTrail): Promise<TrashedSubtree> {
			const trashed = await trash.runExclusive(input.ownerId, (transaction) => trashVisible(transaction, input.nodeId));

			await recordEndedLinks(auditLog, { actorId: input.ownerId, requestId: input.requestId, ended: trashed.endedLinks });

			return trashed;
		}

		const trashed = await transact(input.ownerId, trashWithTrail);

		// Only the item sent: what was inside it went along, and its own history does not change.
		await events.record({ kind: 'trashed', ownerId: input.ownerId, nodeId: input.nodeId });

		return { batchId: trashed.batchId, revokedLinkCount: endedLinkCount(trashed.endedLinks) };
	};
}

// Sends one item the person can see to the trash, under the owner's lock; never the root.
export async function trashVisible(transaction: TrashTransaction, nodeId: NodeId): Promise<TrashedSubtree> {
	const node = await transaction.findOwnedNode(nodeId);

	if (node === null) {
		throw new NotFoundError('Node not found');
	}

	if (isRootFolder(node)) {
		throw new RootFolderImmutableError('The root folder cannot go to the trash');
	}

	return transaction.trash(node.id);
}
