import { NotFoundError } from '../../domain/errors';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { NodeEvent, NodeEventLog } from '../shared/nodeEventLog';
import type { OwnedNode } from '../shared/ownedTarget';

export type ListNodeActivityDependencies = {
	readonly nodes: NodeRepository;
	readonly history: NodeEventLog;
};

export type ListNodeActivity = (input: OwnedNode) => Promise<ReadonlyArray<NodeEvent>>;

// Enough for "what happened lately" in a side panel; the full trail is not a feature.
const MAX_ACTIVITY_EVENTS = 20;

export function buildListNodeActivity({ nodes, history }: ListNodeActivityDependencies): ListNodeActivity {
	return async function listNodeActivity(input: OwnedNode): Promise<ReadonlyArray<NodeEvent>> {
		const node = await nodes.findOwnedNode(input.ownerId, input.nodeId);

		if (node === null) {
			throw new NotFoundError('Node not found');
		}

		return history.listForNode(input.ownerId, input.nodeId, MAX_ACTIVITY_EVENTS);
	};
}
