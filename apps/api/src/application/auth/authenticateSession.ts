import type { User } from '../../domain/users/user';
import type { SessionRepository } from './ports';
import { hashSessionToken, SESSION_IDLE_TIMEOUT_SECONDS, SESSION_TOUCH_INTERVAL_SECONDS } from './sessionPolicy';

export type AuthenticateSession = (sessionToken: string) => Promise<User | null>;

/**
 * The user behind a session token, or null when the session is unknown, revoked, expired or idle.
 */
export function buildAuthenticateSession(sessions: SessionRepository): AuthenticateSession {
	return async function authenticateSession(sessionToken: string): Promise<User | null> {
		const query = {
			tokenHash: hashSessionToken(sessionToken),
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

		return session.user;
	};
}
