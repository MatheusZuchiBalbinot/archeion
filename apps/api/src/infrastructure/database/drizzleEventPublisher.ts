import { driveChangeOf } from '../../application/events/driveChangeOf';
import { historyOfEvent } from '../../application/events/historyOfEvent';
import { consumersOf } from '../../application/events/subscriptions';
import type { DomainEvent, EventPublisher } from '../../application/shared/domainEvents';
import { WORK_QUEUE } from '../../constants/archeion';
import type { Executor } from './database';
import { insertNodeEvents } from './drizzleNodeEventLog';
import { notifyChange, wakeWorker } from './notifications';
import { domainEvents, eventDeliveries } from './schema';

/**
 * Publishes on the executor of the transaction it is made for: everything it writes commits with
 * the change, and both notifications go out only at that commit.
 */
export function createEventPublisher(executor: Executor): EventPublisher {
	return {
		async publish(event: DomainEvent): Promise<void> {
			const { type, ownerId, ...payload } = event;
			const [row] = await executor.insert(domainEvents).values({ ownerId, type, payload }).returning({ id: domainEvents.id });

			if (row === undefined) {
				throw new Error('Inserting the event returned no row');
			}

			await insertNodeEvents(executor, historyOfEvent(event));
			await queueDeliveries(row.id, event);

			const change = driveChangeOf(event);

			if (change !== null) {
				await notifyChange(executor, { ownerId, change });
			}
		},
	};

	async function queueDeliveries(eventId: string, event: DomainEvent): Promise<void> {
		const consumers = consumersOf(event.type);

		if (consumers.length === 0) {
			return;
		}

		await executor.insert(eventDeliveries).values(consumers.map((consumer) => ({ eventId, consumer })));
		await wakeWorker(executor, WORK_QUEUE.deliveries);
	}
}
