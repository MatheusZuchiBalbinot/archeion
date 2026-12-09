import { z } from 'zod';

import { InvalidCursorError } from '../../domain/errors';

// An instant as Postgres writes a `timestamptz` as text, microseconds included: a JavaScript Date
// keeps only milliseconds, and a cursor cut to them skips the rows written in the same millisecond.
export const instantTextSchema = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d{1,6})?[+-]\d{2}(:\d{2})?$/);

export type InstantText = z.infer<typeof instantTextSchema>;

export function encodeCursor(payload: ReadonlyArray<unknown>): string {
	return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

/** Throws InvalidCursorError for anything this API did not produce. */
export function decodeCursor<T>(cursor: string, schema: z.ZodType<T>): T {
	const parsed = schema.safeParse(parseJsonOrNull(cursor));

	if (!parsed.success) {
		throw new InvalidCursorError('The cursor is not valid');
	}

	return parsed.data;
}

function parseJsonOrNull(cursor: string): unknown {
	try {
		return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
	} catch {
		// Not JSON: the schema check right after rejects it as an invalid cursor.
		return null;
	}
}
