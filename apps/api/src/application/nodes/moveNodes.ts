import type { NodeId, UserId } from '@archeion/shared';

import type { DriveNode } from '../../domain/nodes/node';
import type { Transact } from '../shared/transact';
import type { NodeChange, NodeTransaction } from './nodeRepository';
import { updateUnderLock, type NodeUpdate } from './updateNode';

export type MoveNodesDependencies = {
	readonly transact: Transact<NodeChange>;
};

export type MoveNodesInput = {
	readonly ownerId: UserId;
	readonly nodeIds: ReadonlyArray<NodeId>;
	readonly parentId: NodeId;
};

export type MoveNodes = (input: MoveNodesInput) => Promise<ReadonlyArray<DriveNode>>;

/**
 * Moves several items into one folder in one transaction, under the same rules as moving one: all
 * of them, or none when any one cannot go (a name taken there, a folder into itself).
 */
export function buildMoveNodes({ transact }: MoveNodesDependencies): MoveNodes {
	return async function moveNodes(input: MoveNodesInput): Promise<ReadonlyArray<DriveNode>> {
		const nodeIds = [...new Set(input.nodeIds)];

		async function moveAll(transaction: NodeTransaction): Promise<ReadonlyArray<NodeUpdate>> {
			const updates: NodeUpdate[] = [];

			// One at a time: an item moved earlier takes a name a later one may want.
			for (const nodeId of nodeIds) {
				updates.push(await updateUnderLock(transaction, { ownerId: input.ownerId, nodeId, parentId: input.parentId }));
			}

			return updates;
		}

		async function moveWithEvent({ nodes, events }: NodeChange): Promise<ReadonlyArray<NodeUpdate>> {
			const updates = await nodes.runExclusive(input.ownerId, moveAll);
			const moved = updates.filter(isMoved);

			if (moved.length > 0) {
				const fromFolderIds = moved.flatMap(({ before }) => (before.parentId === null ? [] : [before.parentId]));
				const nodeIds = moved.map(({ after }) => after.id);

				await events.publish({ type: 'items_moved', ownerId: input.ownerId, nodeIds, fromFolderIds, toFolderId: input.parentId });
			}

			return updates;
		}

		const updates = await transact(input.ownerId, moveWithEvent);

		return updates.map((update) => update.after);
	};
}

function isMoved({ before, after }: NodeUpdate): boolean {
	return after.parentId !== before.parentId;
}
