import { z } from 'zod';

import type { UserId } from '@archeion/shared';

import { InvalidCursorError, NotFoundError } from '../../domain/errors';
import type { AuditLog, RecordedAuditEvent, SessionRepository } from '../auth/ports';
import { SESSION_IDLE_TIMEOUT_SECONDS } from '../auth/sessionPolicy';
import { hashToken } from '../secureTokens';

export type AccountSecurityDependencies = {
	readonly sessions: SessionRepository;
	readonly auditLog: AuditLog;
};

export type ListedSession = {
	readonly id: string;
	readonly createdAt: Date;
	readonly lastSeenAt: Date;
	readonly isCurrent: boolean;
};

export type SecurityEventsPage = {
	readonly items: ReadonlyArray<RecordedAuditEvent>;
	readonly nextCursor: string | null;
};

export type AccountSecurity = {
	// The one the request came from is told by its token, never sent back.
	readonly listSessions: (input: { readonly ownerId: UserId; readonly currentToken: string }) => Promise<ReadonlyArray<ListedSession>>;
	readonly endSession: (input: { readonly ownerId: UserId; readonly sessionId: string; readonly requestId: string }) => Promise<void>;
	readonly listSecurityEvents: (input: {
		readonly ownerId: UserId;
		readonly cursor: string | null;
		readonly limit: number;
	}) => Promise<SecurityEventsPage>;
};

const cursorSchema = z.uuid();

/**
 * Where the person is signed in, a way to end one of those sessions, and their own security trail.
 */
export function buildAccountSecurity({ sessions, auditLog }: AccountSecurityDependencies): AccountSecurity {
	async function listSessions(input: { readonly ownerId: UserId; readonly currentToken: string }): Promise<ReadonlyArray<ListedSession>> {
		const currentHash = hashToken(input.currentToken);
		const open = await sessions.listOpenForUser(input.ownerId, SESSION_IDLE_TIMEOUT_SECONDS);

		return open.map((session) => ({
			id: session.id,
			createdAt: session.createdAt,
			lastSeenAt: session.lastSeenAt,
			isCurrent: session.tokenHash === currentHash,
		}));
	}

	// Ending one already ended, or someone else's, is the same 404: the id says nothing of others.
	async function endSession(input: { readonly ownerId: UserId; readonly sessionId: string; readonly requestId: string }): Promise<void> {
		if (!(await sessions.revokeForUser(input.ownerId, input.sessionId))) {
			throw new NotFoundError('Session not found');
		}

		await auditLog.record({ actorId: input.ownerId, action: 'session_ended', requestId: input.requestId });
	}

	// One more than asked tells whether there is a next page.
	async function listSecurityEvents(input: {
		readonly ownerId: UserId;
		readonly cursor: string | null;
		readonly limit: number;
	}): Promise<SecurityEventsPage> {
		const beforeId = input.cursor === null ? null : decodeCursor(input.cursor);
		const events = await auditLog.listForActor(input.ownerId, beforeId, input.limit + 1);
		const items = events.slice(0, input.limit);
		const last = items.at(-1);
		const hasMore = events.length > input.limit && last !== undefined;

		return { items, nextCursor: hasMore ? Buffer.from(last.id, 'utf8').toString('base64url') : null };
	}

	return { listSessions, endSession, listSecurityEvents };
}

function decodeCursor(cursor: string): string {
	const parsed = cursorSchema.safeParse(Buffer.from(cursor, 'base64url').toString('utf8'));

	if (!parsed.success) {
		throw new InvalidCursorError('The cursor is not valid');
	}

	return parsed.data;
}
