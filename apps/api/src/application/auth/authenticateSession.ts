import type { User } from '../../domain/users/user';
import { hashToken } from '../secureTokens';
import type { SessionRepository } from './ports';
import { SESSION_IDLE_TIMEOUT_SECONDS, SESSION_TOUCH_INTERVAL_SECONDS } from './sessionPolicy';

// The person behind a session, and when they typed their credentials to open it.
export type AuthenticatedSession = {
	readonly sessionId: string;
	readonly user: User;
	readonly authenticatedAt: Date | null;
};

export type AuthenticateSession = (sessionToken: string) => Promise<AuthenticatedSession | null>;

/**
 * The user behind a session token and when they signed in, or null when the session is unknown, revoked, expired or idle.
 */
export function buildAuthenticateSession(sessions: SessionRepository): AuthenticateSession {
	return async function authenticateSession(sessionToken: string): Promise<AuthenticatedSession | null> {
		const query = {
			tokenHash: hashToken(sessionToken),
			idleTimeoutSeconds: SESSION_IDLE_TIMEOUT_SECONDS,
			touchIntervalSeconds: SESSION_TOUCH_INTERVAL_SECONDS,
		};
		const session = await sessions.findActive(query);

		if (session === null) {
			return null;
		}

		if (session.isTouchDue) {
			await sessions.touch(session.sessionId);
		}

		return { sessionId: session.sessionId, user: session.user, authenticatedAt: session.authenticatedAt };
	};
}
