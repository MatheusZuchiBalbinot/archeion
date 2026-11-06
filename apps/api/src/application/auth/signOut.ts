import type { UserId } from '@archeion/shared';

import { hashToken } from '../secureTokens';
import type { Atomically, Transact } from '../shared/transact';
import type { SessionTrail } from './ports';

export type SignOutDependencies = {
	readonly transact: Transact<SessionTrail>;
	readonly atomically: Atomically<SessionTrail>;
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
	const { atomically } = dependencies;

	return async function signOut(input: SignOutInput): Promise<void> {
		// Whose session it is shows only once revoked, so nothing is locked first.
		async function signOutWithTrail({ sessions, auditLog }: SessionTrail): Promise<void> {
			const userId = await sessions.revoke(hashToken(input.sessionToken));

			if (userId === null) {
				return;
			}

			await auditLog.record({ actorId: userId, action: 'sign_out', requestId: input.requestId });
		}

		await atomically(signOutWithTrail);
	};
}

/**
 * Ends every session of the user, the current one included.
 */
export function buildSignOutEverywhere(dependencies: SignOutDependencies): SignOutEverywhere {
	const { transact } = dependencies;

	return async function signOutEverywhere(input: SignOutEverywhereInput): Promise<void> {
		async function signOutAllWithTrail({ sessions, auditLog }: SessionTrail): Promise<void> {
			await sessions.revokeAllForUser(input.userId);
			await auditLog.record({ actorId: input.userId, action: 'sign_out_everywhere', requestId: input.requestId });
		}

		await transact(input.userId, signOutAllWithTrail);
	};
}
