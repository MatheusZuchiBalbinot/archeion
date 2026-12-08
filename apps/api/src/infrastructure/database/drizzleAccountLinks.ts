import { and, eq, gt, inArray, lte, sql } from 'drizzle-orm';

import type { AccountLinkPurpose, UserId } from '@archeion/shared';

import type { AccountLinks, NewAccountLink, UsedAccountLink } from '../../application/auth/ports';
import { ownedBy } from './access';
import type { Database } from './database';
import { toUserId } from './rowMapping';
import { accountLinks } from './schema';

// Every time comparison uses the database clock, as the sessions do.
export function createAccountLinks(database: Database): AccountLinks {
	return { create, use, deleteForUser, deleteExpired };

	async function create(link: NewAccountLink): Promise<void> {
		const row = {
			userId: link.userId,
			purpose: link.purpose,
			tokenHash: link.tokenHash,
			passwordHash: link.passwordHash,
			newEmail: link.newEmail,
			expiresAt: sql`now() + make_interval(secs => ${link.lifetimeSeconds})`,
		};

		await database.insert(accountLinks).values(row);
	}

	// One statement takes the link: the same token sent twice at once is used once.
	async function use(purpose: AccountLinkPurpose, tokenHash: string): Promise<UsedAccountLink | null> {
		const isLive = and(eq(accountLinks.tokenHash, tokenHash), eq(accountLinks.purpose, purpose), gt(accountLinks.expiresAt, sql`now()`));
		const [row] = await database
			.delete(accountLinks)
			.where(isLive)
			.returning({ userId: accountLinks.userId, passwordHash: accountLinks.passwordHash, newEmail: accountLinks.newEmail });

		if (row === undefined) {
			return null;
		}

		return { userId: toUserId(row.userId), passwordHash: row.passwordHash, newEmail: row.newEmail };
	}

	async function deleteForUser(userId: UserId, purpose: AccountLinkPurpose): Promise<void> {
		await database.delete(accountLinks).where(and(ownedBy(userId, accountLinks.userId), eq(accountLinks.purpose, purpose)));
	}

	async function deleteExpired(limit: number): Promise<number> {
		const isExpired = lte(accountLinks.expiresAt, sql`now()`);
		const batch = database.select({ id: accountLinks.id }).from(accountLinks).where(isExpired).limit(limit);
		const deleted = await database
			.delete(accountLinks)
			.where(and(isExpired, inArray(accountLinks.id, batch)))
			.returning({ id: accountLinks.id });

		return deleted.length;
	}
}
