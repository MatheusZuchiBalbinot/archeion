import { and, desc, eq, lt } from 'drizzle-orm';

import type { UserId } from '@archeion/shared';

import type { AuditEvent, AuditLog, RecordedAuditEvent } from '../../application/auth/ports';
import type { Database } from './database';
import { auditEvents } from './schema';

export function createAuditLog(database: Database): AuditLog {
	return { record, listForActor };

	async function record(event: AuditEvent): Promise<void> {
		await database.insert(auditEvents).values({ actorId: event.actorId, action: event.action, requestId: event.requestId });
	}

	// The ids are time-ordered (UUIDv7), so the newest come first by id alone.
	async function listForActor(actorId: UserId, beforeId: string | null, limit: number): Promise<ReadonlyArray<RecordedAuditEvent>> {
		const isBefore = beforeId === null ? undefined : lt(auditEvents.id, beforeId);

		return database
			.select({ id: auditEvents.id, action: auditEvents.action, occurredAt: auditEvents.occurredAt })
			.from(auditEvents)
			.where(and(eq(auditEvents.actorId, actorId), isBefore))
			.orderBy(desc(auditEvents.id))
			.limit(limit);
	}
}
