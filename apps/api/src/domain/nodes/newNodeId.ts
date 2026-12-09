import { randomUUIDv7 } from 'node:crypto';

import { nodeIdSchema, type NodeId } from '@archeion/shared';

// Time-ordered like the database's own `uuidv7()`, so a node made by the app sorts with the others.
export function newNodeId(): NodeId {
	return nodeIdSchema.parse(randomUUIDv7());
}
