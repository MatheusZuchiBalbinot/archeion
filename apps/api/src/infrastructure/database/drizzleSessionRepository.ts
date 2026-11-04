import { and, eq, gt, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';

import type { UserId } from '@archeion/shared';

import type { ActiveSession, ActiveSessionQuery, NewSession, SessionRepository } from '../../application/auth/ports';
import { isOwnersNode } from './access';
import type { Database } from './database';
import { toNodeId, toUserId } from './rowMapping';
import { nodes, sessions, users } from './schema';

// Every time comparison uses the database clock, so the API's clock never matters.
export function createSessionRepository(database: Database): SessionRepository {
	return { create, findActive, touch, revoke, revokeAllForUser, deleteEndedForUser };

	async function create(session: NewSession): Promise<void> {
		const expiresAt = sql`now() + make_interval(secs => ${session.maxAgeSeconds})`;

		await database.insert(sessions).values({ userId: session.userId, tokenHash: session.tokenHash, expiresAt });
	}

	async function findActive(query: ActiveSessionQuery): Promise<ActiveSession | null> {
		const isActive = and(
			eq(sessions.tokenHash, query.tokenHash),
			isNull(sessions.revokedAt),
			gt(sessions.expiresAt, sql`now()`),
			gt(sessions.lastSeenAt, sql`now() - make_interval(secs => ${query.idleTimeoutSeconds})`),
		);
		const isTouchDue = sql<boolean>`${sessions.lastSeenAt} < now() - make_interval(secs => ${query.touchIntervalSeconds})`;
		const isOwnRoot = and(isOwnersNode, isNull(nodes.parentId));
		const columns = { sessionId: sessions.id, userId: users.id, email: users.email, rootFolderId: nodes.id, isTouchDue };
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

		return { sessionId: row.sessionId, user, isTouchDue: row.isTouchDue };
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
		const isActiveOfUser = and(eq(sessions.userId, userId), isNull(sessions.revokedAt));

		await database
			.update(sessions)
			.set({ revokedAt: sql`now()` })
			.where(isActiveOfUser);
	}

	async function deleteEndedForUser(userId: UserId): Promise<void> {
		const hasEnded = or(isNotNull(sessions.revokedAt), lte(sessions.expiresAt, sql`now()`));

		await database.delete(sessions).where(and(eq(sessions.userId, userId), hasEnded));
	}
}
