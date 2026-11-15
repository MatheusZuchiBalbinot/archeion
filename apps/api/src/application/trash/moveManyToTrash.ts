import type { NodeId, TrashBatchId, UserId } from '@archeion/shared';

import type { NodeEventLog } from '../shared/nodeEventLog';
import type { Transact } from '../shared/transact';
import { endedLinkCount, recordEndedLinks } from './endedLinks';
import { trashVisible } from './moveToTrash';
import type { TrashedSubtree, TrashTransaction, TrashWithTrail } from './trashRepository';

export type MoveManyToTrashDependencies = {
	readonly transact: Transact<TrashWithTrail>;
	readonly events: NodeEventLog;
};

export type MoveManyToTrashInput = {
	readonly ownerId: UserId;
	readonly nodeIds: ReadonlyArray<NodeId>;
	readonly requestId: string;
};

export type TrashedItems = {
	// In the order the items were sent.
	readonly batchIds: ReadonlyArray<TrashBatchId>;
	readonly revokedLinkCount: number;
};

export type MoveManyToTrash = (input: MoveManyToTrashInput) => Promise<TrashedItems>;

/**
 * Sends several items to the trash in one transaction, each in a batch of its own (each comes back
 * on its own), and the links they end to the trail with them: all of them, or none.
 */
export function buildMoveManyToTrash({ transact, events }: MoveManyToTrashDependencies): MoveManyToTrash {
	return async function moveManyToTrash(input: MoveManyToTrashInput): Promise<TrashedItems> {
		const nodeIds = [...new Set(input.nodeIds)];

		async function trashAll(transaction: TrashTransaction): Promise<ReadonlyArray<TrashedSubtree>> {
			const trashed: TrashedSubtree[] = [];

			for (const nodeId of nodeIds) {
				trashed.push(await trashVisible(transaction, nodeId));
			}

			return trashed;
		}

		async function trashWithTrail({ trash, auditLog }: TrashWithTrail): Promise<ReadonlyArray<TrashedSubtree>> {
			const trashed = await trash.runExclusive(input.ownerId, trashAll);

			for (const subtree of trashed) {
				await recordEndedLinks(auditLog, { actorId: input.ownerId, requestId: input.requestId, ended: subtree.endedLinks });
			}

			return trashed;
		}

		const trashed = await transact(input.ownerId, trashWithTrail);

		for (const nodeId of nodeIds) {
			await events.record({ kind: 'trashed', ownerId: input.ownerId, nodeId });
		}

		const revokedLinkCount = trashed.reduce((sum, subtree) => sum + endedLinkCount(subtree.endedLinks), 0);

		return { batchIds: trashed.map((subtree) => subtree.batchId), revokedLinkCount };
	};
}
