import { and, desc, eq, gt, isNotNull, isNull, lte, ne, or, sql, type SQL } from 'drizzle-orm';

import { sessionIdSchema, type SessionId, type UserId } from '@archeion/shared';

import type { ActiveSession, ActiveSessionQuery, NewSession, OpenSession, SessionRepository } from '../../application/auth/ports';
import { isOwnersNode, ownedBy } from './access';
import type { Database } from './database';
import { toNodeId, toUserId } from './rowMapping';
import { nodes, sessions, users } from './schema';

// Every time comparison uses the database clock, so the API's clock never matters.
export function createSessionRepository(database: Database): SessionRepository {
	return { create, findActive, touch, revoke, revokeAllForUser, listOpenForUser, revokeForUser, revokeOthersForUser, deleteEndedForUser };

	async function create(session: NewSession): Promise<void> {
		const expiresAt = sql`now() + make_interval(secs => ${session.maxAgeSeconds})`;

		await database.insert(sessions).values({ userId: session.userId, tokenHash: session.tokenHash, expiresAt });
	}

	async function findActive(query: ActiveSessionQuery): Promise<ActiveSession | null> {
		const isActive = and(eq(sessions.tokenHash, query.tokenHash), isOpen(query.idleTimeoutSeconds));
		const isTouchDue = sql<boolean>`${sessions.lastSeenAt} < now() - make_interval(secs => ${query.touchIntervalSeconds})`;
		const isOwnRoot = and(isOwnersNode, isNull(nodes.parentId));
		const columns = {
			sessionId: sessions.id,
			startedAt: sessions.createdAt,
			userId: users.id,
			email: users.email,
			rootFolderId: nodes.id,
			isTouchDue,
		};
		const [row] = await database
			.select(columns)
			.from(sessions)
			.innerJoin(users, eq(users.id, sessions.userId))
			.innerJoin(nodes, isOwnRoot)
			.where(isActive);

		// A deleted account keeps its row without an email, and opens nothing.
		if (row === undefined || row.email === null) {
			return null;
		}

		const user = { id: toUserId(row.userId), email: row.email, rootFolderId: toNodeId(row.rootFolderId) };

		return { sessionId: row.sessionId, user, startedAt: row.startedAt, isTouchDue: row.isTouchDue };
	}

	async function touch(sessionId: string): Promise<void> {
		await database
			.update(sessions)
			.set({ lastSeenAt: sql`now()` })
			.where(eq(sessions.id, sessionId));
	}

	async function revoke(tokenHash: string): Promise<UserId | null> {
		const isActiveToken = and(eq(sessions.tokenHash, tokenHash), isNull(sessions.revokedAt));
		const [row] = await database
			.update(sessions)
			.set({ revokedAt: sql`now()` })
			.where(isActiveToken)
			.returning({ userId: sessions.userId });

		return row === undefined ? null : toUserId(row.userId);
	}

	async function revokeAllForUser(userId: UserId): Promise<void> {
		const isActiveOfUser = and(ownedBy(userId, sessions.userId), isNull(sessions.revokedAt));

		await database
			.update(sessions)
			.set({ revokedAt: sql`now()` })
			.where(isActiveOfUser);
	}

	async function listOpenForUser(userId: UserId, idleTimeoutSeconds: number): Promise<ReadonlyArray<OpenSession>> {
		const rows = await database
			.select({ id: sessions.id, tokenHash: sessions.tokenHash, createdAt: sessions.createdAt, lastSeenAt: sessions.lastSeenAt })
			.from(sessions)
			.where(and(ownedBy(userId, sessions.userId), isOpen(idleTimeoutSeconds)))
			.orderBy(desc(sessions.createdAt), desc(sessions.id));

		return rows.map((row) => ({ ...row, id: sessionIdSchema.parse(row.id) }));
	}

	async function revokeForUser(userId: UserId, sessionId: SessionId): Promise<boolean> {
		const revoked = await database
			.update(sessions)
			.set({ revokedAt: sql`now()` })
			.where(and(eq(sessions.id, sessionId), ownedBy(userId, sessions.userId), isNull(sessions.revokedAt)))
			.returning({ id: sessions.id });

		return revoked.length > 0;
	}

	async function revokeOthersForUser(userId: UserId, keptTokenHash: string): Promise<number> {
		const revoked = await database
			.update(sessions)
			.set({ revokedAt: sql`now()` })
			.where(and(ownedBy(userId, sessions.userId), isNull(sessions.revokedAt), ne(sessions.tokenHash, keptTokenHash)))
			.returning({ id: sessions.id });

		return revoked.length;
	}

	async function deleteEndedForUser(userId: UserId): Promise<void> {
		const hasEnded = or(isNotNull(sessions.revokedAt), lte(sessions.expiresAt, sql`now()`));

		await database.delete(sessions).where(and(ownedBy(userId, sessions.userId), hasEnded));
	}
}

function isOpen(idleTimeoutSeconds: number): SQL | undefined {
	return and(
		isNull(sessions.revokedAt),
		gt(sessions.expiresAt, sql`now()`),
		gt(sessions.lastSeenAt, sql`now() - make_interval(secs => ${idleTimeoutSeconds})`),
	);
}
