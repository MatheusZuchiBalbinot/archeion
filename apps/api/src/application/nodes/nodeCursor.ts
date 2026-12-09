import { z } from 'zod';

import { nodeIdSchema } from '@archeion/shared';

import { decodeCursor, encodeCursor } from '../shared/opaqueCursor';
import type { NodeSortKey } from './nodeRepository';

const cursorPayloadSchema = z.tuple([z.number().int(), z.string(), nodeIdSchema]);

export function encodeNodeCursor(sortKey: NodeSortKey): string {
	return encodeCursor([sortKey.kindOrder, sortKey.nameKey, sortKey.id]);
}

export function decodeNodeCursor(cursor: string): NodeSortKey {
	const [kindOrder, nameKey, id] = decodeCursor(cursor, cursorPayloadSchema);

	return { kindOrder, nameKey, id };
}
