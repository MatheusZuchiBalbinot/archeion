import type { ACCOUNT_LINK_PURPOSE, AccountLinkPurpose, SessionId, UserId } from '@archeion/shared';

import type { AccountLinkId } from '../../domain/users/accountLinkId';
import type { User } from '../../domain/users/user';
import type { AuditLog } from '../shared/auditLog';
import type { EventPublisher } from '../shared/domainEvents';

export type NewSession = {
	readonly userId: UserId;
	readonly tokenHash: string;
	readonly maxAgeSeconds: number;
	readonly authenticatedAt: Date | null;
};

export type ActiveSessionQuery = {
	readonly tokenHash: string;
	readonly idleTimeoutSeconds: number;
	readonly touchIntervalSeconds: number;
};

export type ActiveSession = {
	readonly sessionId: string;
	readonly user: User;
	// When the person last typed the password in this session: at the sign-in, or again before a
	// final action. Null for the shared demonstration, which opens without one.
	readonly authenticatedAt: Date | null;
	// The last use is older than the touch interval and should be recorded.
	readonly isTouchDue: boolean;
};

// An account as a sign-in sees it.
export type AccountCredentials = {
	readonly user: User;
	// Null while the address waits for its confirmation, and for the shared demonstration.
	readonly passwordHash: string | null;
	readonly isEmailVerified: boolean;
};

export interface AccountRepository {
	// Makes an account, and its root folder, that waits for its address to be confirmed; null when
	// the address already has an account. Two sign-ups at once with one address make one account.
	createUnconfirmed(email: string): Promise<UserId | null>;
	// Only an account still open: a deleted one keeps no address.
	findByEmail(email: string): Promise<AccountCredentials | null>;
	findById(userId: UserId): Promise<AccountCredentials | null>;
	// The address confirmed and the password chosen at sign-up set, in one statement: false when the
	// address was confirmed already, by another of its links.
	confirmAddress(userId: UserId, passwordHash: string): Promise<boolean>;
	// A new password. Reaching it through an emailed link proves the inbox too, so an address not yet
	// confirmed is confirmed from now.
	setPassword(userId: UserId, passwordHash: string): Promise<void>;
	// False when another account took the address in the meantime.
	changeEmail(userId: UserId, email: string): Promise<boolean>;
	// The shared demonstration, made with its root folder the first time it is asked for.
	findOrCreateDemo(): Promise<User>;
	// The accounts whose address was never confirmed, made before `before`, with their root folder: a
	// batch at a time. Returns how many went.
	deleteUnconfirmedOlderThan(before: Date, limit: number): Promise<number>;
}

// Made without its token: whoever sends the email makes it then.
export type NewAccountLink = {
	readonly userId: UserId;
	readonly purpose: AccountLinkPurpose;
	readonly lifetimeSeconds: number;
	// Only the confirmation of a new account holds a password: the one chosen at sign-up.
	readonly passwordHash: string | null;
	// Only a change of address holds the new one.
	readonly newEmail: string | null;
};

// A link whose email is going out, with the token it now answers to.
export type IssuedAccountLink =
	| { readonly purpose: AccountLinkPurposes['confirm_email'] | AccountLinkPurposes['reset_password'] }
	| { readonly purpose: AccountLinkPurposes['change_email']; readonly newEmail: string };

// A link taken: it works no more.
export type UsedAccountLink = {
	readonly userId: UserId;
	readonly passwordHash: string | null;
	readonly newEmail: string | null;
};

export interface AccountLinks {
	create(link: NewAccountLink): Promise<AccountLinkId>;
	// Sets the token the link answers to, replacing any earlier one: only the newest email works.
	// Null when the link is gone (used, replaced) or past its time.
	issueToken(linkId: AccountLinkId, tokenHash: string): Promise<IssuedAccountLink | null>;
	// Takes the link for good when it exists, has this purpose and has not expired; null otherwise.
	use(purpose: AccountLinkPurpose, tokenHash: string): Promise<UsedAccountLink | null>;
	// Every other link of the account with this purpose: an earlier email stops working.
	deleteForUser(userId: UserId, purpose: AccountLinkPurpose): Promise<void>;
	// The links past their time, a batch at a time. Returns how many went.
	deleteExpired(limit: number): Promise<number>;
}

export type OpenSession = {
	readonly id: SessionId;
	readonly tokenHash: string;
	readonly createdAt: Date;
	readonly lastSeenAt: Date;
	readonly label: string | null;
};

export interface SessionRepository {
	create(session: NewSession): Promise<void>;
	// The password typed again in this session: a final action may follow.
	markAuthenticated(tokenHash: string, authenticatedAt: Date): Promise<void>;
	// Only a session that is neither revoked, expired nor idle for too long.
	findActive(query: ActiveSessionQuery): Promise<ActiveSession | null>;
	touch(sessionId: string): Promise<void>;
	// Returns the session's user, or null when no active session had that token.
	revoke(tokenHash: string): Promise<UserId | null>;
	revokeAllForUser(userId: UserId): Promise<void>;
	// The ones still usable (not revoked, expired nor idle past the timeout), newest first.
	listOpenForUser(userId: UserId, idleTimeoutSeconds: number): Promise<ReadonlyArray<OpenSession>>;
	// False when no open session of the user had that id.
	revokeForUser(userId: UserId, sessionId: SessionId): Promise<boolean>;
	// False when no open session of the user had that id.
	labelForUser(userId: UserId, sessionId: SessionId, label: string | null): Promise<boolean>;
	// Every open session of the user but the one with this token hash; how many it ended.
	revokeOthersForUser(userId: UserId, keptTokenHash: string): Promise<number>;
	// Keeps the table bounded: a user's revoked and expired sessions go away at their next sign-in.
	deleteEndedForUser(userId: UserId): Promise<void>;
}

// What a change to sessions writes in one transaction: the sessions, and its line of the trail.
export type SessionTrail = {
	readonly sessions: SessionRepository;
	readonly auditLog: AuditLog;
};

// What a change to the account's credentials writes in one transaction, with the event whose email
// tells the address.
export type AccountTrail = SessionTrail & {
	readonly accounts: AccountRepository;
	readonly accountLinks: AccountLinks;
	readonly events: EventPublisher;
};

type AccountLinkPurposes = typeof ACCOUNT_LINK_PURPOSE;
