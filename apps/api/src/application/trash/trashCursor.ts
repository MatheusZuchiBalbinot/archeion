import { z } from 'zod';

import { trashBatchIdSchema } from '@archeion/shared';

import { InvalidCursorError } from '../../domain/errors';
import type { TrashCursor } from './trashRepository';

const cursorPayloadSchema = z.tuple([z.iso.datetime(), trashBatchIdSchema]);

export function encodeTrashCursor(cursor: TrashCursor): string {
	return Buffer.from(JSON.stringify([cursor.trashedAt.toISOString(), cursor.id]), 'utf8').toString('base64url');
}

/**
 * Reads a cursor back. Throws InvalidCursorError for anything this API did not produce.
 */
export function decodeTrashCursor(cursor: string): TrashCursor {
	const parsed = cursorPayloadSchema.safeParse(parseJsonOrNull(cursor));

	if (!parsed.success) {
		throw new InvalidCursorError('The cursor is not valid');
	}

	const [trashedAt, id] = parsed.data;

	return { trashedAt: new Date(trashedAt), id };
}

function parseJsonOrNull(cursor: string): unknown {
	try {
		return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
	} catch {
		// Not JSON: the schema check right after rejects it as an invalid cursor.
		return null;
	}
}
