import { z } from 'zod';

import type { AssistantNodeRef } from '@archeion/shared';

import type { DriveNode } from '../../domain/nodes/node';

// Why the model proposes a change, shown on the card the person confirms.
export const reasonSchema = z.string().trim().min(1).max(300);

export const REASON_PROPERTY = {
	type: 'string',
	description: 'One short sentence, in the person’s language, saying why: shown on the card.',
} as const;

// The answer a propose_* tool gives when it records nothing, so the model never claims it worked.
export function notProposed(reason: string): string {
	return `Not proposed: ${reason}.`;
}

// An item as the card names it, without another request.
export function nodeRefOf(node: DriveNode): AssistantNodeRef {
	return { id: node.id, name: node.name, kind: node.kind };
}
