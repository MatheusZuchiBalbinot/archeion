import type { NodeId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { DriveNode } from '../../domain/nodes/node';
import type { NodeRepository } from './nodeRepository';

export type SetManyStarredInput = {
	readonly ownerId: UserId;
	readonly nodeIds: ReadonlyArray<NodeId>;
	readonly isStarred: boolean;
};

export type SetManyStarred = (input: SetManyStarredInput) => Promise<ReadonlyArray<DriveNode>>;

// An item starred again keeps when it was first starred.
export function buildSetManyStarred(nodes: NodeRepository): SetManyStarred {
	return async function setManyStarred(input: SetManyStarredInput): Promise<ReadonlyArray<DriveNode>> {
		const nodeIds = [...new Set(input.nodeIds)];
		const changed = await nodes.setManyStarred(input.ownerId, nodeIds, input.isStarred);

		if (changed === null) {
			throw new NotFoundError('Item not found');
		}

		return changed;
	};
}
