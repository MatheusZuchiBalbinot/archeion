import type { UserId } from '@archeion/shared';

import { hashToken } from '../secureTokens';
import type { Clock } from '../shared/clock';
import type { SessionRepository } from './ports';
import { verifyAccountPassword, type PasswordCheck } from './verifyAccountPassword';

export type ReauthenticateDependencies = PasswordCheck & {
	readonly sessions: Pick<SessionRepository, 'markAuthenticated'>;
	readonly clock: Clock;
};

export type ReauthenticateInput = {
	readonly userId: UserId;
	readonly sessionToken: string;
	readonly password: string;
};

export type Reauthenticate = (input: ReauthenticateInput) => Promise<void>;

/**
 * The password typed again in this session, so that an action that cannot be undone (deleting the
 * account, ending every session) may follow in the next few minutes. Only this session: one left
 * open elsewhere gains nothing.
 */
export function buildReauthenticate(dependencies: ReauthenticateDependencies): Reauthenticate {
	const { sessions, clock } = dependencies;

	return async function reauthenticate(input: ReauthenticateInput): Promise<void> {
		await verifyAccountPassword(dependencies, input.userId, input.password);
		await sessions.markAuthenticated(hashToken(input.sessionToken), clock());
	};
}
