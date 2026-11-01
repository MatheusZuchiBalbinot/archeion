import { z } from 'zod';

import { documentSortSchema, nodeIdSchema, type DocumentSort } from '@archeion/shared';

import { InvalidCursorError } from '../../domain/errors';
import type { DocumentSortKey } from '../views/nodeViews';

// The order it was made for goes with it: a cursor of one order is no good for another.
const cursorPayloadSchema = z.tuple([documentSortSchema, z.string(), nodeIdSchema]);

/**
 * An opaque cursor for the next page of documents: the order, and the last document's sort key.
 */
export function encodeDocumentCursor(sort: DocumentSort, sortKey: DocumentSortKey): string {
	return Buffer.from(JSON.stringify([sort, sortKey.value, sortKey.id]), 'utf8').toString('base64url');
}

/**
 * Reads a cursor back. Throws InvalidCursorError for anything this API did not produce for this order.
 */
export function decodeDocumentCursor(cursor: string, sort: DocumentSort): DocumentSortKey {
	const parsed = cursorPayloadSchema.safeParse(parseJsonOrNull(cursor));

	if (!parsed.success || parsed.data[0] !== sort) {
		throw new InvalidCursorError('The cursor is not valid');
	}

	const [, value, id] = parsed.data;

	return { value, id };
}

function parseJsonOrNull(cursor: string): unknown {
	try {
		return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
	} catch {
		// Not JSON: the schema check right after rejects it as an invalid cursor.
		return null;
	}
}
