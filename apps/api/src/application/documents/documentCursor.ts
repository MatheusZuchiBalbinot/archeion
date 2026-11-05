import { z } from 'zod';

import { documentSortSchema, nodeIdSchema, type DocumentSort } from '@archeion/shared';

import { InvalidCursorError } from '../../domain/errors';
import { decodeCursor, encodeCursor } from '../shared/opaqueCursor';
import type { DocumentSortKey } from './documentReads';

// The order it was made for goes with it: a cursor of one order is no good for another.
const cursorPayloadSchema = z.tuple([documentSortSchema, z.string(), nodeIdSchema]);

export function encodeDocumentCursor(sort: DocumentSort, sortKey: DocumentSortKey): string {
	return encodeCursor([sort, sortKey.value, sortKey.id]);
}

export function decodeDocumentCursor(cursor: string, sort: DocumentSort): DocumentSortKey {
	const [cursorSort, value, id] = decodeCursor(cursor, cursorPayloadSchema);

	if (cursorSort !== sort) {
		throw new InvalidCursorError('The cursor belongs to another order');
	}

	return { value, id };
}
