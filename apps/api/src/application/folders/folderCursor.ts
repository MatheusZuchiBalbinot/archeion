import { z } from 'zod';

import { nodeIdSchema } from '@archeion/shared';

import { InvalidCursorError } from '../../domain/errors';
import type { FolderSortKey } from './folderRepository';

const cursorPayloadSchema = z.tuple([z.string(), nodeIdSchema]);

/**
 * An opaque cursor for the next page: the sort key of the last folder the client received.
 */
export function encodeFolderCursor(sortKey: FolderSortKey): string {
	const payload = JSON.stringify([sortKey.nameKey, sortKey.id]);

	return Buffer.from(payload, 'utf8').toString('base64url');
}

/**
 * Reads a cursor back. Throws InvalidCursorError for anything this API did not produce.
 */
export function decodeFolderCursor(cursor: string): FolderSortKey {
	const parsed = cursorPayloadSchema.safeParse(parseJsonOrNull(cursor));

	if (!parsed.success) {
		throw new InvalidCursorError('The cursor is not valid');
	}

	const [nameKey, id] = parsed.data;

	return { nameKey, id };
}

function parseJsonOrNull(cursor: string): unknown {
	try {
		return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
	} catch {
		// Not JSON: the schema check right after rejects it as an invalid cursor.
		return null;
	}
}
