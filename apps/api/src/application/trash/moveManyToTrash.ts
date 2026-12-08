import type { NodeId, TrashBatchId, UserId } from '@archeion/shared';

import type { Transact } from '../shared/transact';
import { endedLinkCount, recordEndedLinks } from './endedLinks';
import { trashVisible, type TrashedVisible } from './moveToTrash';
import type { TrashTransaction, TrashWithTrail } from './trashRepository';

export type MoveManyToTrashDependencies = {
	readonly transact: Transact<TrashWithTrail>;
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
export function buildMoveManyToTrash({ transact }: MoveManyToTrashDependencies): MoveManyToTrash {
	return async function moveManyToTrash(input: MoveManyToTrashInput): Promise<TrashedItems> {
		const nodeIds = [...new Set(input.nodeIds)];

		async function trashAll(transaction: TrashTransaction): Promise<ReadonlyArray<TrashedVisible>> {
			const trashed: TrashedVisible[] = [];

			for (const nodeId of nodeIds) {
				trashed.push(await trashVisible(transaction, nodeId));
			}

			return trashed;
		}

		async function trashWithTrail({ trash, auditLog, events }: TrashWithTrail): Promise<ReadonlyArray<TrashedVisible>> {
			const trashed = await trash.runExclusive(input.ownerId, trashAll);

			for (const subtree of trashed) {
				await recordEndedLinks(auditLog, { actorId: input.ownerId, requestId: input.requestId, ended: subtree.endedLinks });
			}

			const fromFolderIds = trashed.map((subtree) => subtree.fromFolderId);

			await events.publish({ type: 'items_trashed', ownerId: input.ownerId, nodeIds, fromFolderIds });

			return trashed;
		}

		const trashed = await transact(input.ownerId, trashWithTrail);

		const revokedLinkCount = trashed.reduce((sum, subtree) => sum + endedLinkCount(subtree.endedLinks), 0);

		return { batchIds: trashed.map((subtree) => subtree.batchId), revokedLinkCount };
	};
}
