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
	// Null for the shared demonstration, which opens without one.
	readonly authenticatedAt: Date | null;
	// The last use is older than the touch interval.
	readonly isTouchDue: boolean;
};

export type AccountCredentials = {
	readonly user: User;
	// Null while the address waits for its confirmation, and for the shared demonstration.
	readonly passwordHash: string | null;
	readonly isEmailVerified: boolean;
};

export interface AccountRepository {
	// With its root folder, waiting for its address to be confirmed; null when the address already has an account. Two
	// sign-ups at once with one address make one account.
	createUnconfirmed(email: string): Promise<UserId | null>;
	// Only an account still open: a deleted one keeps no address.
	findByEmail(email: string): Promise<AccountCredentials | null>;
	findById(userId: UserId): Promise<AccountCredentials | null>;
	// In one statement: false when another of its links confirmed the address already.
	confirmAddress(userId: UserId, passwordHash: string): Promise<boolean>;
	// Reaching it through an emailed link proves the inbox too, so an unconfirmed address is confirmed from now.
	setPassword(userId: UserId, passwordHash: string): Promise<void>;
	// False when another account took the address in the meantime.
	changeEmail(userId: UserId, email: string): Promise<boolean>;
	// The shared demonstration, made with its root folder the first time it is asked for.
	findOrCreateDemo(): Promise<User>;
	// With their root folder, a batch at a time. Returns how many went.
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

export type IssuedAccountLink =
	| { readonly purpose: AccountLinkPurposes['confirm_email'] | AccountLinkPurposes['reset_password'] }
	| { readonly purpose: AccountLinkPurposes['change_email']; readonly newEmail: string };

export type UsedAccountLink = {
	readonly userId: UserId;
	readonly passwordHash: string | null;
	readonly newEmail: string | null;
};

export interface AccountLinks {
	create(link: NewAccountLink): Promise<AccountLinkId>;
	// Replacing any earlier one: only the newest email works. Null when the link is gone (used, replaced) or past its
	// time.
	issueToken(linkId: AccountLinkId, tokenHash: string): Promise<IssuedAccountLink | null>;
	// For good, when it exists, has this purpose and has not expired.
	use(purpose: AccountLinkPurpose, tokenHash: string): Promise<UsedAccountLink | null>;
	// An earlier email stops working.
	deleteForUser(userId: UserId, purpose: AccountLinkPurpose): Promise<void>;
	// A batch at a time. Returns how many went.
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
	// A final action may follow.
	markAuthenticated(tokenHash: string, authenticatedAt: Date): Promise<void>;
	// Only a session that is neither revoked, expired nor idle for too long.
	findActive(query: ActiveSessionQuery): Promise<ActiveSession | null>;
	touch(sessionId: string): Promise<void>;
	// Null when no active session had that token.
	revoke(tokenHash: string): Promise<UserId | null>;
	revokeAllForUser(userId: UserId): Promise<void>;
	// Not revoked, expired nor idle past the timeout; newest first.
	listOpenForUser(userId: UserId, idleTimeoutSeconds: number): Promise<ReadonlyArray<OpenSession>>;
	// False when no open session of the user had that id.
	revokeForUser(userId: UserId, sessionId: SessionId): Promise<boolean>;
	// False when no open session of the user had that id.
	labelForUser(userId: UserId, sessionId: SessionId, label: string | null): Promise<boolean>;
	// Returns how many it ended.
	revokeOthersForUser(userId: UserId, keptTokenHash: string): Promise<number>;
	// Keeps the table bounded.
	deleteEndedForUser(userId: UserId): Promise<void>;
}

export type SessionTrail = {
	readonly sessions: SessionRepository;
	readonly auditLog: AuditLog;
};

// With the event whose email tells the address.
export type AccountTrail = SessionTrail & {
	readonly accounts: AccountRepository;
	readonly accountLinks: AccountLinks;
	readonly events: EventPublisher;
};

type AccountLinkPurposes = typeof ACCOUNT_LINK_PURPOSE;
