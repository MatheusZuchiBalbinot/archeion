import type { NodeId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { NodeEvent, NodeEventLog } from '../shared/nodeEventLog';

export type ListNodeActivityDependencies = {
	readonly nodes: NodeRepository;
	readonly events: NodeEventLog;
};

export type ListNodeActivityInput = {
	readonly ownerId: UserId;
	readonly nodeId: NodeId;
};

export type ListNodeActivity = (input: ListNodeActivityInput) => Promise<ReadonlyArray<NodeEvent>>;

// Enough for "what happened lately" in a side panel; the full trail is not a feature.
const MAX_ACTIVITY_EVENTS = 20;

export function buildListNodeActivity({ nodes, events }: ListNodeActivityDependencies): ListNodeActivity {
	return async function listNodeActivity(input: ListNodeActivityInput): Promise<ReadonlyArray<NodeEvent>> {
		const node = (await nodes.findOwnedFolder(input.ownerId, input.nodeId)) ?? (await nodes.findOwnedFile(input.ownerId, input.nodeId));

		if (node === null) {
			throw new NotFoundError('Node not found');
		}

		return events.listForNode(input.ownerId, input.nodeId, MAX_ACTIVITY_EVENTS);
	};
}
