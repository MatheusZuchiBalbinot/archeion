import { and, isNull, sql } from 'drizzle-orm';

import type { VerifiedIdentity } from '../../application/auth/identityProvider';
import type { AccountRepository } from '../../application/auth/ports';
import type { User } from '../../domain/users/user';
import { ownedBy } from './access';
import type { Database } from './database';
import { toNodeId, toUserId } from './rowMapping';
import { nodes, users } from './schema';

const ROOT_FOLDER_NAME = '';

export function createAccountRepository(database: Database): AccountRepository {
	return { findOrCreateBySubject };

	/**
	 * Safe under concurrent first sign-ins: the unique subject and the one-root-per-owner index
	 * let Postgres arbitrate, so a race ends with one user and one root folder.
	 */
	function findOrCreateBySubject(identity: VerifiedIdentity): Promise<User> {
		return database.transaction(async (transaction) => {
			const userValues = { oidcSubject: identity.subject, email: identity.email };
			const userUpdate = { email: identity.email, updatedAt: sql`now()` };
			const [user] = await transaction
				.insert(users)
				.values(userValues)
				.onConflictDoUpdate({ target: users.oidcSubject, set: userUpdate })
				.returning({ id: users.id, email: users.email });

			if (user === undefined) {
				throw new Error('Upserting the user returned no row');
			}

			const rootValues = { ownerId: user.id, parentId: null, kind: 'folder' as const, name: ROOT_FOLDER_NAME };

			await transaction.insert(nodes).values(rootValues).onConflictDoNothing();

			const isOwnRoot = and(ownedBy(toUserId(user.id)), isNull(nodes.parentId));
			const [root] = await transaction.select({ id: nodes.id }).from(nodes).where(isOwnRoot);

			if (root === undefined) {
				throw new Error('The user has no root folder');
			}

			return { id: toUserId(user.id), email: user.email, rootFolderId: toNodeId(root.id) };
		});
	}
}
