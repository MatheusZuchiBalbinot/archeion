import { z } from 'zod';

import { nodeIdSchema } from '@archeion/shared';

import { InvalidCursorError } from '../../domain/errors';
import type { TimeSortKey } from '../shared/located';

const cursorPayloadSchema = z.tuple([z.iso.datetime(), nodeIdSchema]);

/**
 * An opaque cursor for the next page of a newest-first view.
 */
export function encodeTimeCursor(sortKey: TimeSortKey): string {
	const payload = JSON.stringify([sortKey.at.toISOString(), sortKey.id]);

	return Buffer.from(payload, 'utf8').toString('base64url');
}

/**
 * Reads a cursor back. Throws InvalidCursorError for anything this API did not produce.
 */
export function decodeTimeCursor(cursor: string): TimeSortKey {
	const parsed = cursorPayloadSchema.safeParse(parseJsonOrNull(cursor));

	if (!parsed.success) {
		throw new InvalidCursorError('The cursor is not valid');
	}

	const [at, id] = parsed.data;

	return { at: new Date(at), id };
}

function parseJsonOrNull(cursor: string): unknown {
	try {
		return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
	} catch {
		// Not JSON: the schema check right after rejects it as an invalid cursor.
		return null;
	}
}
