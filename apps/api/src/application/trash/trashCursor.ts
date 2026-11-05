import { z } from 'zod';

import { trashBatchIdSchema } from '@archeion/shared';

import { decodeCursor, encodeCursor, instantTextSchema } from '../shared/opaqueCursor';
import type { TrashCursor } from './trashRepository';

const cursorPayloadSchema = z.tuple([instantTextSchema, trashBatchIdSchema]);

export function encodeTrashCursor(cursor: TrashCursor): string {
	return encodeCursor([cursor.trashedAt, cursor.id]);
}

export function decodeTrashCursor(cursor: string): TrashCursor {
	const [trashedAt, id] = decodeCursor(cursor, cursorPayloadSchema);

	return { trashedAt, id };
}
