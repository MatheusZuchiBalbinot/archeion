import { and, gt, isNull, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';

type LinkLifetime = {
	readonly revokedAt: AnyPgColumn;
	readonly expiresAt: AnyPgColumn;
};

/** What else a kind asks of a working link (an access or a file left) its own repository adds. */
export function isOpenLink(link: LinkLifetime): SQL | undefined {
	return and(isNull(link.revokedAt), gt(link.expiresAt, sql`now()`));
}
