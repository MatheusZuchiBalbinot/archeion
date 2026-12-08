import type { User } from '../../domain/users/user';
import { generateToken, hashToken } from '../secureTokens';
import type { Transact } from '../shared/transact';
import type { SessionTrail } from './ports';
import { SESSION_MAX_AGE_SECONDS } from './sessionPolicy';

export type CompleteSignInDependencies = {
	readonly transact: Transact<SessionTrail>;
};

export type CompleteSignInInput = {
	readonly user: User;
	// When the password was typed; null for the shared demonstration, which opens without one.
	readonly authenticatedAt: Date | null;
	readonly requestId: string;
};

export type SignedIn = {
	readonly user: User;
	// Goes to the browser in the session cookie and nowhere else.
	readonly sessionToken: string;
};

export type CompleteSignIn = (input: CompleteSignInInput) => Promise<SignedIn>;

/**
 * Opens a session for an account whose credentials checked out: a new random token, of which the
 * database keeps only the digest, and its line in the trail.
 */
export function buildCompleteSignIn(dependencies: CompleteSignInDependencies): CompleteSignIn {
	const { transact } = dependencies;

	return async function completeSignIn(input: CompleteSignInInput): Promise<SignedIn> {
		const { user } = input;
		const sessionToken = generateToken();
		const newSession = {
			userId: user.id,
			tokenHash: hashToken(sessionToken),
			maxAgeSeconds: SESSION_MAX_AGE_SECONDS,
			authenticatedAt: input.authenticatedAt,
		};

		async function openWithTrail({ sessions, auditLog }: SessionTrail): Promise<void> {
			await sessions.deleteEndedForUser(user.id);
			await sessions.create(newSession);
			await auditLog.record({ actorId: user.id, action: 'sign_in', requestId: input.requestId });
		}

		await transact(user.id, openWithTrail);

		return { user, sessionToken };
	};
}
