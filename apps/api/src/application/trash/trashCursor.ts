import { z } from 'zod';

import { trashBatchIdSchema, trashSortSchema, type TrashSort } from '@archeion/shared';

import { InvalidCursorError } from '../../domain/errors';
import { decodeCursor, encodeCursor } from '../shared/opaqueCursor';
import type { TrashCursor } from './trashRepository';

// The order it was made for goes with it: a cursor of one order is no good for another.
const cursorPayloadSchema = z.tuple([trashSortSchema, z.string(), trashBatchIdSchema]);

export function encodeTrashCursor(sort: TrashSort, cursor: TrashCursor): string {
	return encodeCursor([sort, cursor.value, cursor.id]);
}

export function decodeTrashCursor(cursor: string, sort: TrashSort): TrashCursor {
	const [cursorSort, value, id] = decodeCursor(cursor, cursorPayloadSchema);

	if (cursorSort !== sort) {
		throw new InvalidCursorError('The cursor belongs to another order');
	}

	return { value, id };
}
