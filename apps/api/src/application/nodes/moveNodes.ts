import type { NodeId, UserId } from '@archeion/shared';

import type { DriveNode } from '../../domain/nodes/node';
import type { NodeEventLog } from '../shared/nodeEventLog';
import type { NodeRepository, NodeTransaction } from './nodeRepository';
import { updateUnderLock, type NodeUpdate } from './updateNode';

export type MoveNodesDependencies = {
	readonly nodes: NodeRepository;
	readonly events: NodeEventLog;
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
export function buildMoveNodes({ nodes, events }: MoveNodesDependencies): MoveNodes {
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

		const updates = await nodes.runExclusive(input.ownerId, moveAll);

		const moved = updates.filter(({ before, after }) => after.parentId !== before.parentId);

		await events.recordAll(moved.map(({ after }) => ({ kind: 'moved', ownerId: input.ownerId, nodeId: after.id, folderId: input.parentId })));

		return updates.map((update) => update.after);
	};
}
