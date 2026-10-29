import type { NodeId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { DriveNode } from '../../domain/nodes/node';
import type { NodeRepository } from './nodeRepository';

export type SetStarredInput = {
	readonly ownerId: UserId;
	readonly nodeId: NodeId;
	readonly isStarred: boolean;
};

export type SetStarred = (input: SetStarredInput) => Promise<DriveNode>;

// Idempotent: starring a favorite again keeps when it was first starred.
export function buildSetStarred(nodes: NodeRepository): SetStarred {
	return async function setStarred(input: SetStarredInput): Promise<DriveNode> {
		const node = await nodes.setStarred(input.ownerId, input.nodeId, input.isStarred);

		if (node === null) {
			throw new NotFoundError('Item not found');
		}

		return node;
	};
}
