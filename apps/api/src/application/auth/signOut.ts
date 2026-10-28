import type { UserId } from '@archeion/shared';

import type { AuditLog, SessionRepository } from './ports';
import { hashSessionToken } from './sessionPolicy';

export type SignOutDependencies = {
	readonly sessions: SessionRepository;
	readonly auditLog: AuditLog;
};

export type SignOutInput = {
	readonly sessionToken: string;
	readonly requestId: string;
};

export type SignOutEverywhereInput = {
	readonly userId: UserId;
	readonly requestId: string;
};

export type SignOut = (input: SignOutInput) => Promise<void>;

export type SignOutEverywhere = (input: SignOutEverywhereInput) => Promise<void>;

/**
 * Ends one session. Signing out twice, or with an unknown token, is a no-op.
 */
export function buildSignOut(dependencies: SignOutDependencies): SignOut {
	const { sessions, auditLog } = dependencies;

	return async function signOut(input: SignOutInput): Promise<void> {
		const userId = await sessions.revoke(hashSessionToken(input.sessionToken));

		if (userId === null) {
			return;
		}

		await auditLog.record({ actorId: userId, action: 'sign_out', requestId: input.requestId });
	};
}

/**
 * Ends every session of the user, the current one included.
 */
export function buildSignOutEverywhere(dependencies: SignOutDependencies): SignOutEverywhere {
	const { sessions, auditLog } = dependencies;

	return async function signOutEverywhere(input: SignOutEverywhereInput): Promise<void> {
		await sessions.revokeAllForUser(input.userId);
		await auditLog.record({ actorId: input.userId, action: 'sign_out_everywhere', requestId: input.requestId });
	};
}
