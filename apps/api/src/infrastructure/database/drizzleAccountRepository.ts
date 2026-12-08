import { and, eq, inArray, isNotNull, isNull, lt, sql } from 'drizzle-orm';

import type { UserId } from '@archeion/shared';

import type { AccountCredentials, AccountRepository } from '../../application/auth/ports';
import { DEMO_EMAIL } from '../../domain/users/demoAccount';
import type { User } from '../../domain/users/user';
import { isOwnersNode } from './access';
import type { Database, Executor } from './database';
import { isUniqueViolation } from './postgresErrors';
import { ensureRootFolder } from './rootFolder';
import { toNodeId, toUserId } from './rowMapping';
import { nodes, users } from './schema';

const UNIQUE_EMAIL = 'users_email_unique';

const credentialColumns = {
	id: users.id,
	email: users.email,
	passwordHash: users.passwordHash,
	emailVerifiedAt: users.emailVerifiedAt,
	rootFolderId: nodes.id,
};

type CredentialRow = {
	readonly id: string;
	readonly email: string | null;
	readonly passwordHash: string | null;
	readonly emailVerifiedAt: Date | null;
	readonly rootFolderId: string;
};

export function createAccountRepository(database: Database): AccountRepository {
	return {
		createUnconfirmed,
		findByEmail,
		findById,
		confirmAddress,
		setPassword,
		changeEmail,
		findOrCreateDemo,
		deleteUnconfirmedOlderThan,
	};

	// The unique address lets Postgres arbitrate: two sign-ups at once make one account.
	function createUnconfirmed(email: string): Promise<UserId | null> {
		return database.transaction(async (transaction) => {
			const [user] = await transaction.insert(users).values({ email }).onConflictDoNothing({ target: users.email }).returning({ id: users.id });

			if (user === undefined) {
				return null;
			}

			const userId = toUserId(user.id);

			await ensureRootFolder(transaction, userId);

			return userId;
		});
	}

	// A deleted account keeps no address, so looking one up by it finds only accounts still open.
	async function findByEmail(email: string): Promise<AccountCredentials | null> {
		const [row] = await selectCredentials(database).where(eq(users.email, email));

		return row === undefined ? null : toCredentials(row);
	}

	async function findById(userId: UserId): Promise<AccountCredentials | null> {
		const [row] = await selectCredentials(database).where(and(eq(users.id, userId), isNotNull(users.email)));

		return row === undefined ? null : toCredentials(row);
	}

	async function confirmAddress(userId: UserId, passwordHash: string): Promise<boolean> {
		const confirmed = { passwordHash, emailVerifiedAt: sql`now()`, updatedAt: sql`now()` };
		const isWaiting = and(eq(users.id, userId), isNotNull(users.email), isNull(users.emailVerifiedAt));
		const rows = await database.update(users).set(confirmed).where(isWaiting).returning({ id: users.id });

		return rows.length > 0;
	}

	async function setPassword(userId: UserId, passwordHash: string): Promise<void> {
		const changed = { passwordHash, emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())`, updatedAt: sql`now()` };

		await database.update(users).set(changed).where(eq(users.id, userId));
	}

	// In a savepoint of its own: a refused address must not end the transaction around it.
	async function changeEmail(userId: UserId, email: string): Promise<boolean> {
		try {
			await database.transaction(async (savepoint) => {
				await savepoint
					.update(users)
					.set({ email, updatedAt: sql`now()` })
					.where(eq(users.id, userId));
			});

			return true;
		} catch (error) {
			if (isUniqueViolation(error, UNIQUE_EMAIL)) {
				return false;
			}

			throw error;
		}
	}

	// Confirmed from the start, and with no password: nobody signs up with its address, nobody signs
	// in to it. A deleted demonstration keeps no address, so the next call makes a new one.
	function findOrCreateDemo(): Promise<User> {
		return database.transaction(async (transaction) => {
			const demo = { email: DEMO_EMAIL, emailVerifiedAt: sql`now()` };
			const [user] = await transaction
				.insert(users)
				.values(demo)
				.onConflictDoUpdate({ target: users.email, set: { updatedAt: sql`now()` } })
				.returning({ id: users.id });

			if (user === undefined) {
				throw new Error('Upserting the demonstration returned no row');
			}

			const userId = toUserId(user.id);
			const rootFolderId = await ensureRootFolder(transaction, userId);

			return { id: userId, email: DEMO_EMAIL, rootFolderId };
		});
	}

	// An account never confirmed could not sign in, so its root folder is all it holds; one that
	// holds anything else is left alone.
	function deleteUnconfirmedOlderThan(before: Date, limit: number): Promise<number> {
		return database.transaction(async (transaction) => {
			const isAbandoned = and(isNotNull(users.email), isNull(users.emailVerifiedAt), lt(users.createdAt, before));
			const holdsMoreThanRoot = sql`exists (select 1 from ${nodes} where ${isOwnersNode} and ${nodes.parentId} is not null)`;
			const doomed = await transaction
				.select({ id: users.id })
				.from(users)
				.where(and(isAbandoned, sql`not ${holdsMoreThanRoot}`))
				.limit(limit)
				.for('update', { skipLocked: true });
			const ids = doomed.map((row) => row.id);

			if (ids.length === 0) {
				return 0;
			}

			await transaction.delete(nodes).where(inArray(nodes.ownerId, ids));

			const deleted = await transaction.delete(users).where(inArray(users.id, ids)).returning({ id: users.id });

			return deleted.length;
		});
	}
}

function selectCredentials(executor: Executor) {
	const isOwnRoot = and(isOwnersNode, isNull(nodes.parentId));

	return executor.select(credentialColumns).from(users).innerJoin(nodes, isOwnRoot);
}

function toCredentials(row: CredentialRow): AccountCredentials | null {
	if (row.email === null) {
		return null;
	}

	const user = { id: toUserId(row.id), email: row.email, rootFolderId: toNodeId(row.rootFolderId) };

	return { user, passwordHash: row.passwordHash, isEmailVerified: row.emailVerifiedAt !== null };
}
