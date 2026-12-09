import { inArray, lt } from 'drizzle-orm';

import type { DomainEventPurge } from '../../application/activity/purgeOldEvents';
import type { Database } from './database';
import { domainEvents } from './schema';

export function createDomainEventPurge(database: Database): DomainEventPurge {
	return { deleteOlderThan };

	async function deleteOlderThan(before: Date, limit: number): Promise<number> {
		const batch = database
			.select({ id: domainEvents.id })
			.from(domainEvents)
			.where(lt(domainEvents.occurredAt, before))
			.limit(limit);
		const deleted = await database
			.delete(domainEvents)
			.where(inArray(domainEvents.id, batch))
			.returning({ id: domainEvents.id });

		return deleted.length;
	}
}
