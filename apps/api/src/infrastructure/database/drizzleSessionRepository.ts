import { and, desc, eq, gt, isNotNull, isNull, lte, ne, or, sql, type Placeholder, type SQL } from 'drizzle-orm';

import { sessionIdSchema, type SessionId, type UserId } from '@archeion/shared';

import type {
	ActiveSession,
	ActiveSessionQuery,
	NewSession,
	OpenSession,
	SessionRepository,
} from '../../application/auth/authPorts';
import { isOwnersNode, ownedBy } from './access';
import type { Database } from './database';
import { toNodeId, toUserId } from './rowMapping';
import { nodes, sessions, users } from './schema';

// Every time comparison uses the database clock, so the API's clock never matters.
export function createSessionRepository(database: Database): SessionRepository {
	// Built once and prepared on each connection: every signed-in request looks its session up, and
	// building the statement again each time was a good part of the API's CPU.
	const activeSession = prepareActiveSessionQuery(database);

	return {
		create,
		markAuthenticated,
		findActive,
		touch,
		revoke,
		revokeAllForUser,
		listOpenForUser,
		revokeForUser,
		labelForUser,
		revokeOthersForUser,
		deleteEndedForUser,
	};

	async function create(session: NewSession): Promise<void> {
		const expiresAt = sql`now() + make_interval(secs => ${session.maxAgeSeconds})`;

		const row = {
			userId: session.userId,
			tokenHash: session.tokenHash,
			authenticatedAt: session.authenticatedAt,
			expiresAt,
		};

		await database.insert(sessions).values(row);
	}

	async function markAuthenticated(tokenHash: string, authenticatedAt: Date): Promise<void> {
		await database.update(sessions).set({ authenticatedAt }).where(eq(sessions.tokenHash, tokenHash));
	}

	async function findActive(query: ActiveSessionQuery): Promise<ActiveSession | null> {
		const [row] = await activeSession.execute(query);

		// A deleted account keeps its row without an email, and opens nothing.
		if (row === undefined || row.email === null) {
			return null;
		}

		const user = { id: toUserId(row.userId), email: row.email, rootFolderId: toNodeId(row.rootFolderId) };

		return { sessionId: row.sessionId, user, authenticatedAt: row.authenticatedAt, isTouchDue: row.isTouchDue };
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
			.select({
				id: sessions.id,
				tokenHash: sessions.tokenHash,
				createdAt: sessions.createdAt,
				lastSeenAt: sessions.lastSeenAt,
				label: sessions.label,
			})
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

	async function labelForUser(userId: UserId, sessionId: SessionId, label: string | null): Promise<boolean> {
		const labeled = await database
			.update(sessions)
			.set({ label })
			.where(and(eq(sessions.id, sessionId), ownedBy(userId, sessions.userId), isNull(sessions.revokedAt)))
			.returning({ id: sessions.id });

		return labeled.length > 0;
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

function prepareActiveSessionQuery(database: Database) {
	const idleTimeoutSeconds = sql.placeholder('idleTimeoutSeconds');
	const isActive = and(eq(sessions.tokenHash, sql.placeholder('tokenHash')), isOpen(idleTimeoutSeconds));
	const isTouchDue = sql<boolean>`${sessions.lastSeenAt} < now() - make_interval(secs => ${sql.placeholder('touchIntervalSeconds')})`;
	const isOwnRoot = and(isOwnersNode, isNull(nodes.parentId));
	const columns = {
		sessionId: sessions.id,
		authenticatedAt: sessions.authenticatedAt,
		userId: users.id,
		email: users.email,
		rootFolderId: nodes.id,
		isTouchDue,
	};

	return database
		.select(columns)
		.from(sessions)
		.innerJoin(users, eq(users.id, sessions.userId))
		.innerJoin(nodes, isOwnRoot)
		.where(isActive)
		.prepare('find_active_session');
}

function isOpen(idleTimeoutSeconds: number | Placeholder): SQL | undefined {
	return and(
		isNull(sessions.revokedAt),
		gt(sessions.expiresAt, sql`now()`),
		gt(sessions.lastSeenAt, sql`now() - make_interval(secs => ${idleTimeoutSeconds})`),
	);
}
