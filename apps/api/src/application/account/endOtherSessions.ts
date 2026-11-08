import type { UserId } from '@archeion/shared';

import type { SessionTrail } from '../auth/ports';
import { hashToken } from '../secureTokens';
import type { Transact } from '../shared/transact';

export type EndOtherSessionsDependencies = {
	readonly transact: Transact<SessionTrail>;
};

export type EndOtherSessionsInput = {
	readonly ownerId: UserId;
	// The cookie of the request: its session is the one that stays.
	readonly currentToken: string;
	readonly requestId: string;
};

export type EndOtherSessions = (input: EndOtherSessionsInput) => Promise<number>;

/**
 * Ends every session of the person but the one asking: a browser forgotten somewhere, closed in one
 * go instead of one by one. Leaves a line in the trail when it ended any.
 */
export function buildEndOtherSessions({ transact }: EndOtherSessionsDependencies): EndOtherSessions {
	return async function endOtherSessions(input: EndOtherSessionsInput): Promise<number> {
		async function endWithTrail({ sessions, auditLog }: SessionTrail): Promise<number> {
			const ended = await sessions.revokeOthersForUser(input.ownerId, hashToken(input.currentToken));

			if (ended > 0) {
				await auditLog.record({ actorId: input.ownerId, action: 'session_ended', requestId: input.requestId });
			}

			return ended;
		}

		return transact(input.ownerId, endWithTrail);
	};
}
