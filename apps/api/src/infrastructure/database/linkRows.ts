import { and, gt, isNull, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';

// The columns every public link has: when it ends, and when it was ended early.
type LinkLifetime = {
	readonly revokedAt: AnyPgColumn;
	readonly expiresAt: AnyPgColumn;
};

/**
 * A public link neither revoked nor expired, whatever it opens. What else a kind asks of a working
 * link (an access or a file left) its own repository adds.
 */
export function isOpenLink(link: LinkLifetime): SQL | undefined {
	return and(isNull(link.revokedAt), gt(link.expiresAt, sql`now()`));
}
