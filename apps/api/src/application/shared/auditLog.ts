import type { AuditAction, AuditEventId, UserId } from '@archeion/shared';

export type AuditEvent = {
	readonly actorId: UserId;
	readonly action: AuditAction;
	readonly requestId: string;
};

export type RecordedAuditEvent = {
	readonly id: AuditEventId;
	readonly action: AuditAction;
	readonly occurredAt: Date;
};

// A sign-in that did not check out: nobody is known, so only where it came from, coarsely.
export type FailedSignIn = {
	readonly clientNetwork: string;
	readonly requestId: string;
};

/**
 * The security trail: links, sessions, deletions, failed sign-ins. Every area that changes one of
 * them writes its line here, in the same transaction as the change.
 */
export interface AuditLog {
	record(event: AuditEvent): Promise<void>;
	recordFailedSignIn(failure: FailedSignIn): Promise<void>;
	// The actor's events, newest first, older than `beforeId` when given.
	listForActor(actorId: UserId, beforeId: AuditEventId | null, limit: number): Promise<ReadonlyArray<RecordedAuditEvent>>;
}
