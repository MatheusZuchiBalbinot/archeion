import type { AuditEvent, AuditLog } from '../../application/auth/ports';
import type { Database } from './database';
import { auditEvents } from './schema';

export function createAuditLog(database: Database): AuditLog {
	return { record };

	async function record(event: AuditEvent): Promise<void> {
		await database.insert(auditEvents).values({ actorId: event.actorId, action: event.action, requestId: event.requestId });
	}
}
