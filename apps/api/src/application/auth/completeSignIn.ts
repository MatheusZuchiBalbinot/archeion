import type { User } from '../../domain/users/user';
import type { VerifiedIdentity } from './identityProvider';
import type { AccountRepository, AuditLog, SessionRepository } from './ports';
import { generateSessionToken, hashSessionToken, SESSION_MAX_AGE_SECONDS } from './sessionPolicy';

export type CompleteSignInDependencies = {
	readonly accounts: AccountRepository;
	readonly sessions: SessionRepository;
	readonly auditLog: AuditLog;
};

export type CompleteSignInInput = {
	readonly identity: VerifiedIdentity;
	readonly requestId: string;
};

export type SignedIn = {
	readonly user: User;
	// Goes to the browser in the session cookie and nowhere else.
	readonly sessionToken: string;
};

export type CompleteSignIn = (input: CompleteSignInInput) => Promise<SignedIn>;

export function buildCompleteSignIn(dependencies: CompleteSignInDependencies): CompleteSignIn {
	const { accounts, sessions, auditLog } = dependencies;

	return async function completeSignIn(input: CompleteSignInInput): Promise<SignedIn> {
		const user = await accounts.findOrCreateBySubject(input.identity);
		const sessionToken = generateSessionToken();
		const newSession = { userId: user.id, tokenHash: hashSessionToken(sessionToken), maxAgeSeconds: SESSION_MAX_AGE_SECONDS };

		await sessions.deleteEndedForUser(user.id);
		await sessions.create(newSession);
		await auditLog.record({ actorId: user.id, action: 'sign_in', requestId: input.requestId });

		return { user, sessionToken };
	};
}
