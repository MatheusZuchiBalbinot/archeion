import { z } from 'zod';

import { nodeIdSchema } from '@archeion/shared';

import { InvalidCursorError } from '../../domain/errors';
import type { NodeSortKey } from './nodeRepository';

const cursorPayloadSchema = z.tuple([z.number().int(), z.string(), nodeIdSchema]);

/**
 * An opaque cursor for the next page: the sort key of the last node the client received.
 */
export function encodeNodeCursor(sortKey: NodeSortKey): string {
	const payload = JSON.stringify([sortKey.kindOrder, sortKey.nameKey, sortKey.id]);

	return Buffer.from(payload, 'utf8').toString('base64url');
}

/**
 * Reads a cursor back. Throws InvalidCursorError for anything this API did not produce.
 */
export function decodeNodeCursor(cursor: string): NodeSortKey {
	const parsed = cursorPayloadSchema.safeParse(parseJsonOrNull(cursor));

	if (!parsed.success) {
		throw new InvalidCursorError('The cursor is not valid');
	}

	const [kindOrder, nameKey, id] = parsed.data;

	return { kindOrder, nameKey, id };
}

function parseJsonOrNull(cursor: string): unknown {
	try {
		return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
	} catch {
		// Not JSON: the schema check right after rejects it as an invalid cursor.
		return null;
	}
}
