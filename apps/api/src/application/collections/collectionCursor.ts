import { z } from 'zod';

import { nodeIdSchema } from '@archeion/shared';

import { decodeCursor, encodeCursor } from '../shared/opaqueCursor';
import type { CollectionSortKey } from './collectionReads';

const cursorPayloadSchema = z.tuple([z.number().int(), nodeIdSchema]);

// The place of the last item received.
export function encodeCollectionCursor(sortKey: CollectionSortKey): string {
	return encodeCursor([sortKey.position, sortKey.id]);
}

export function decodeCollectionCursor(cursor: string): CollectionSortKey {
	const [position, id] = decodeCursor(cursor, cursorPayloadSchema);

	return { position, id };
}
