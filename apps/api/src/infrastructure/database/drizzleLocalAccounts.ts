import { sql } from 'drizzle-orm';

import type { User } from '../../domain/users/user';
import type { Database } from './database';
import { ensureRootFolder } from './rootFolder';
import { firstRow, toUserId } from './rowMapping';
import { users } from './schema';

export type LocalAccounts = {
	ensure(email: string, passwordHash: string): Promise<User>;
};

/**
 * For the local stack and the tests, never the API, where an account opens only through the link sent to its address.
 * Running it again puts the password back and keeps the drive.
 */
export function createLocalAccounts(database: Database): LocalAccounts {
	return {
		ensure(email: string, passwordHash: string): Promise<User> {
			return database.transaction(async (transaction) => {
				const confirmed = { email, passwordHash, emailVerifiedAt: sql`now()` };
				const user = firstRow(
					await transaction
						.insert(users)
						.values(confirmed)
						.onConflictDoUpdate({
							target: users.email,
							set: { passwordHash, emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())` },
						})
						.returning({ id: users.id }),
					'Upserting a local account',
				);

				const userId = toUserId(user.id);
				const rootFolderId = await ensureRootFolder(transaction, userId);

				return { id: userId, email, rootFolderId };
			});
		},
	};
}
