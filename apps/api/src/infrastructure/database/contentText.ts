import { sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';

/**
 * The text read from a file without the "[page N]" and "[slide N]" lines the reader adds: they say
 * where a passage is to the assistant, but are no words of the file.
 */
export function withoutPageMarkers(text: AnyPgColumn | SQL): SQL<string> {
	return sql<string>`regexp_replace(${text}, '^\\[(?:page|slide) \\d+\\]$', '', 'gn')`;
}
