import { z } from 'zod';

import { InvalidCursorError } from '../../domain/errors';
import type { ActivitySortKey } from '../views/nodeViews';

const cursorPayloadSchema = z.tuple([z.iso.datetime(), z.uuid()]);

/**
 * An opaque cursor for the next page of the drive's activity.
 */
export function encodeActivityCursor(sortKey: ActivitySortKey): string {
	const payload = JSON.stringify([sortKey.at.toISOString(), sortKey.eventId]);

	return Buffer.from(payload, 'utf8').toString('base64url');
}

/**
 * Reads a cursor back. Throws InvalidCursorError for anything this API did not produce.
 */
export function decodeActivityCursor(cursor: string): ActivitySortKey {
	const parsed = cursorPayloadSchema.safeParse(parseJsonOrNull(cursor));

	if (!parsed.success) {
		throw new InvalidCursorError('The cursor is not valid');
	}

	const [at, eventId] = parsed.data;

	return { at: new Date(at), eventId };
}

function parseJsonOrNull(cursor: string): unknown {
	try {
		return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
	} catch {
		// Not JSON: the schema check right after rejects it as an invalid cursor.
		return null;
	}
}
