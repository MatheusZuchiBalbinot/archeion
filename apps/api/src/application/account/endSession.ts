import type { SessionId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { AuditLog, SessionRepository } from '../auth/ports';

export type EndSessionDependencies = {
	readonly sessions: SessionRepository;
	readonly auditLog: AuditLog;
};

export type EndSessionInput = {
	readonly ownerId: UserId;
	readonly sessionId: SessionId;
	readonly requestId: string;
};

export type EndSession = (input: EndSessionInput) => Promise<void>;

/**
 * Ends one of the person's sessions. One already ended, or someone else's, is the same 404: the id
 * says nothing of others.
 */
export function buildEndSession({ sessions, auditLog }: EndSessionDependencies): EndSession {
	return async function endSession(input: EndSessionInput): Promise<void> {
		const isEnded = await sessions.revokeForUser(input.ownerId, input.sessionId);

		if (!isEnded) {
			throw new NotFoundError('Session not found');
		}

		await auditLog.record({ actorId: input.ownerId, action: 'session_ended', requestId: input.requestId });
	};
}
