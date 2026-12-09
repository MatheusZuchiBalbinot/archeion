import { and, desc, eq, inArray, lt } from 'drizzle-orm';

import { AUDIT_ACTION, auditEventIdSchema, type AuditEventId, type UserId } from '@archeion/shared';

import type { FailedSignInPurge } from '../../application/activity/purgeOldEvents';
import type { AuditEvent, AuditLog, FailedSignIn, RecordedAuditEvent } from '../../application/shared/auditLog';
import { ownedBy } from './access';
import type { Database } from './database';
import { auditEvents } from './schema';

export function createAuditLog(database: Database): AuditLog {
	return { record, recordFailedSignIn, listForActor };

	async function record(event: AuditEvent): Promise<void> {
		await database
			.insert(auditEvents)
			.values({ actorId: event.actorId, action: event.action, requestId: event.requestId });
	}

	async function recordFailedSignIn(failure: FailedSignIn): Promise<void> {
		await database.insert(auditEvents).values({
			actorId: null,
			action: AUDIT_ACTION.sign_in_failed,
			requestId: failure.requestId,
			clientNetwork: failure.clientNetwork,
		});
	}

	// The ids are time-ordered (UUIDv7), so the newest come first by id alone.
	async function listForActor(
		actorId: UserId,
		beforeId: AuditEventId | null,
		limit: number,
	): Promise<ReadonlyArray<RecordedAuditEvent>> {
		const isBefore = beforeId === null ? undefined : lt(auditEvents.id, beforeId);

		const rows = await database
			.select({ id: auditEvents.id, action: auditEvents.action, occurredAt: auditEvents.occurredAt })
			.from(auditEvents)
			.where(and(ownedBy(actorId, auditEvents.actorId), isBefore))
			.orderBy(desc(auditEvents.id))
			.limit(limit);

		return rows.map((row) => ({ ...row, id: auditEventIdSchema.parse(row.id) }));
	}
}

/** Failed sign-ins keep a network, so they go sooner than the rest of the trail. */
export function createFailedSignInPurge(database: Database): FailedSignInPurge {
	return { deleteOlderThan };

	async function deleteOlderThan(before: Date, limit: number): Promise<number> {
		const isOldFailure = and(eq(auditEvents.action, AUDIT_ACTION.sign_in_failed), lt(auditEvents.occurredAt, before));
		const batch = database.select({ id: auditEvents.id }).from(auditEvents).where(isOldFailure).limit(limit);
		const deleted = await database
			.delete(auditEvents)
			.where(inArray(auditEvents.id, batch))
			.returning({ id: auditEvents.id });

		return deleted.length;
	}
}
