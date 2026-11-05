import { z } from 'zod';

import { nodeIdSchema } from '@archeion/shared';

import type { TimeSortKey } from '../shared/located';
import { decodeCursor, encodeCursor, instantTextSchema } from '../shared/opaqueCursor';

const cursorPayloadSchema = z.tuple([instantTextSchema, nodeIdSchema]);

export function encodeTimeCursor(sortKey: TimeSortKey): string {
	return encodeCursor([sortKey.at, sortKey.id]);
}

export function decodeTimeCursor(cursor: string): TimeSortKey {
	const [at, id] = decodeCursor(cursor, cursorPayloadSchema);

	return { at, id };
}
