import type { SessionId, UserId } from '@archeion/shared';

import type { SessionRepository } from '../auth/authPorts';
import { SESSION_IDLE_TIMEOUT_SECONDS } from '../auth/sessionPolicy';
import { hashToken } from '../shared/secureTokens';

export type ListedSession = {
	readonly id: SessionId;
	readonly createdAt: Date;
	readonly lastSeenAt: Date;
	readonly isCurrent: boolean;
	readonly label: string | null;
};

export type ListSessionsInput = {
	readonly ownerId: UserId;
	// Tells which one is this, and is never sent back.
	readonly currentToken: string;
};

export type ListSessions = (input: ListSessionsInput) => Promise<ReadonlyArray<ListedSession>>;

/** No address nor device is kept. */
export function buildListSessions(sessions: SessionRepository): ListSessions {
	return async function listSessions(input: ListSessionsInput): Promise<ReadonlyArray<ListedSession>> {
		const currentHash = hashToken(input.currentToken);
		const open = await sessions.listOpenForUser(input.ownerId, SESSION_IDLE_TIMEOUT_SECONDS);

		return open.map((session) => ({
			id: session.id,
			createdAt: session.createdAt,
			lastSeenAt: session.lastSeenAt,
			isCurrent: session.tokenHash === currentHash,
			label: session.label,
		}));
	};
}
