import type { SessionId, UserId } from '@archeion/shared';

import type { User } from '../../domain/users/user';
import type { AuditLog } from '../shared/auditLog';
import type { AccountIdentity } from './identityProvider';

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
	// When the person typed their credentials for the sign-in that opened it, null when the provider
	// did not say. Not when the session opened: a provider can open one without asking for anything.
	readonly authenticatedAt: Date | null;
	// The last use is older than the touch interval and should be recorded.
	readonly isTouchDue: boolean;
};

export interface AccountRepository {
	// Creates the user and their root folder on the first sign-in; later sign-ins refresh the email.
	findOrCreateBySubject(identity: AccountIdentity): Promise<User>;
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
