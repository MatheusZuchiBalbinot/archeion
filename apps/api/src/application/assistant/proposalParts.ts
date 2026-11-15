import { z } from 'zod';

import { MAX_ASSISTANT_PROPOSAL_ITEMS, nodeIdSchema, type AssistantNodeRef } from '@archeion/shared';

import type { DriveNode } from '../../domain/nodes/node';

// Why the model proposes a change, shown on the card the person confirms.
export const reasonSchema = z
	.string()
	.trim()
	.min(1)
	.max(300)
	.describe('One short sentence, in the person’s language, saying why: shown on the card.');

// The items a proposal acts on.
export const nodeIdsSchema = z
	.array(nodeIdSchema)
	.min(1)
	.max(MAX_ASSISTANT_PROPOSAL_ITEMS)
	.describe(`The ids of the items, from a read tool (at most ${String(MAX_ASSISTANT_PROPOSAL_ITEMS)}).`);

// The answer a propose_* tool gives when it records nothing, so the model never claims it worked.
export function notProposed(reason: string): string {
	return `Not proposed: ${reason}.`;
}

// An item as the card names it, without another request.
export function nodeRefOf(node: DriveNode): AssistantNodeRef {
	return { id: node.id, name: node.name, kind: node.kind };
}
