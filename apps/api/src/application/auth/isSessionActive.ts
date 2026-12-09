import { hashToken } from '../shared/secureTokens';
import type { SessionRepository } from './authPorts';
import { SESSION_IDLE_TIMEOUT_SECONDS, SESSION_TOUCH_INTERVAL_SECONDS } from './sessionPolicy';

export type IsSessionActive = (sessionToken: string) => Promise<boolean>;

/**
 * For a response that outlives its request (an event stream). It never counts as activity: a tab left open must still
 * go idle.
 */
export function buildIsSessionActive(sessions: Pick<SessionRepository, 'findActive'>): IsSessionActive {
	return async function isSessionActive(sessionToken: string): Promise<boolean> {
		const query = {
			tokenHash: hashToken(sessionToken),
			idleTimeoutSeconds: SESSION_IDLE_TIMEOUT_SECONDS,
			touchIntervalSeconds: SESSION_TOUCH_INTERVAL_SECONDS,
		};

		return (await sessions.findActive(query)) !== null;
	};
}
