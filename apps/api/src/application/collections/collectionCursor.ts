import { z } from 'zod';

import { nodeIdSchema } from '@archeion/shared';

import { InvalidCursorError } from '../../domain/errors';
import type { CollectionSortKey } from '../views/nodeViews';

const cursorPayloadSchema = z.tuple([z.number().int(), nodeIdSchema]);

/**
 * An opaque cursor for the next page of a collection: the place of the last item received.
 */
export function encodeCollectionCursor(sortKey: CollectionSortKey): string {
	return Buffer.from(JSON.stringify([sortKey.position, sortKey.id]), 'utf8').toString('base64url');
}

/**
 * Reads a cursor back. Throws InvalidCursorError for anything this API did not produce.
 */
export function decodeCollectionCursor(cursor: string): CollectionSortKey {
	const parsed = cursorPayloadSchema.safeParse(parseJsonOrNull(cursor));

	if (!parsed.success) {
		throw new InvalidCursorError('The cursor is not valid');
	}

	const [position, id] = parsed.data;

	return { position, id };
}

function parseJsonOrNull(cursor: string): unknown {
	try {
		return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
	} catch {
		// Not JSON: the schema check right after rejects it as an invalid cursor.
		return null;
	}
}
