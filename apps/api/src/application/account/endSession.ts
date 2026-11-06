import type { SessionId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { SessionTrail } from '../auth/ports';
import type { Transact } from '../shared/transact';

export type EndSessionDependencies = {
	readonly transact: Transact<SessionTrail>;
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
export function buildEndSession({ transact }: EndSessionDependencies): EndSession {
	return async function endSession(input: EndSessionInput): Promise<void> {
		async function endWithTrail({ sessions, auditLog }: SessionTrail): Promise<void> {
			const isEnded = await sessions.revokeForUser(input.ownerId, input.sessionId);

			if (!isEnded) {
				throw new NotFoundError('Session not found');
			}

			await auditLog.record({ actorId: input.ownerId, action: 'session_ended', requestId: input.requestId });
		}

		await transact(input.ownerId, endWithTrail);
	};
}
