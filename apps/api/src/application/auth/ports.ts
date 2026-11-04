import type { UserId } from '@archeion/shared';

import type { User } from '../../domain/users/user';
import type { VerifiedIdentity } from './identityProvider';

export type NewSession = {
	readonly userId: UserId;
	readonly tokenHash: string;
	readonly maxAgeSeconds: number;
};

export type ActiveSessionQuery = {
	readonly tokenHash: string;
	readonly idleTimeoutSeconds: number;
	readonly touchIntervalSeconds: number;
};

export type ActiveSession = {
	readonly sessionId: string;
	readonly user: User;
	// The last use is older than the touch interval and should be recorded.
	readonly isTouchDue: boolean;
};

export type AuditAction =
	| 'sign_in'
	| 'sign_out'
	| 'sign_out_everywhere'
	| 'trash_emptied'
	| 'trash_items_deleted'
	| 'share_link_created'
	| 'share_link_revoked'
	| 'upload_link_created'
	| 'upload_link_revoked'
	| 'album_link_created'
	| 'album_link_revoked'
	| 'account_deleted';

export type AuditEvent = {
	readonly actorId: UserId;
	readonly action: AuditAction;
	readonly requestId: string;
};

export interface AccountRepository {
	// Creates the user and their root folder on the first sign-in; later sign-ins refresh the email.
	findOrCreateBySubject(identity: VerifiedIdentity): Promise<User>;
}

export interface SessionRepository {
	create(session: NewSession): Promise<void>;
	// Only a session that is neither revoked, expired nor idle for too long.
	findActive(query: ActiveSessionQuery): Promise<ActiveSession | null>;
	touch(sessionId: string): Promise<void>;
	// Returns the session's user, or null when no active session had that token.
	revoke(tokenHash: string): Promise<UserId | null>;
	revokeAllForUser(userId: UserId): Promise<void>;
	// Keeps the table bounded: a user's revoked and expired sessions go away at their next sign-in.
	deleteEndedForUser(userId: UserId): Promise<void>;
}

export interface AuditLog {
	record(event: AuditEvent): Promise<void>;
}
