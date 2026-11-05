import { z } from 'zod';

import { decodeCursor, encodeCursor, instantTextSchema } from '../shared/opaqueCursor';
import type { ActivitySortKey } from './activityReads';

const cursorPayloadSchema = z.tuple([instantTextSchema, z.uuid()]);

export function encodeActivityCursor(sortKey: ActivitySortKey): string {
	return encodeCursor([sortKey.at, sortKey.eventId]);
}

export function decodeActivityCursor(cursor: string): ActivitySortKey {
	const [at, eventId] = decodeCursor(cursor, cursorPayloadSchema);

	return { at, eventId };
}
