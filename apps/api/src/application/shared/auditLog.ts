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

// Nobody is known, so only where it came from, coarsely.
export type FailedSignIn = {
	readonly clientNetwork: string;
	readonly requestId: string;
};

/** Every area writes its line in the same transaction as the change. */
export interface AuditLog {
	record(event: AuditEvent): Promise<void>;
	recordFailedSignIn(failure: FailedSignIn): Promise<void>;
	// Newest first, older than `beforeId` when given.
	listForActor(
		actorId: UserId,
		beforeId: AuditEventId | null,
		limit: number,
	): Promise<ReadonlyArray<RecordedAuditEvent>>;
}
