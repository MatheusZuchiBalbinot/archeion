import { and, asc, eq, isNull, lt, lte, or, sql } from 'drizzle-orm';

import type { ClaimedDelivery, DeliveryQueue } from '../../application/events/deliveryQueue';
import type { EventConsumer } from '../../application/events/subscriptions';
import { domainEventIdSchema, type DomainEventId } from '../../domain/events/domainEventId';
import type { Database } from './database';
import { toDomainEvent } from './domainEventRows';
import { domainEvents, eventDeliveries } from './schema';

type DeliveryKey = {
	readonly eventId: DomainEventId;
	readonly consumer: EventConsumer;
};

type ClaimedRow = DeliveryKey & { readonly attempts: number };

// Every time comparison uses the database clock: two workers on two machines agree on it.
export function createDeliveryQueue(database: Database): DeliveryQueue {
	return { claimNext, complete, retryLater, setAside };

	async function claimNext(reclaimAfterSeconds: number): Promise<ClaimedDelivery | null> {
		const claimed = await claimRow(reclaimAfterSeconds);

		if (claimed === null) {
			return null;
		}

		const [row] = await database
			.select({ type: domainEvents.type, ownerId: domainEvents.ownerId, payload: domainEvents.payload })
			.from(domainEvents)
			.where(eq(domainEvents.id, claimed.eventId));

		if (row === undefined) {
			throw new Error(`Delivery of event ${claimed.eventId} lacks its event`);
		}

		try {
			return { ...claimed, event: toDomainEvent(row) };
		} catch (error) {
			// Tried again it would fail the same way: it waits for whoever looks into it.
			await markDead(claimed, `Unreadable event: ${String(error)}`);

			return await claimNext(reclaimAfterSeconds);
		}
	}

	async function claimRow(reclaimAfterSeconds: number): Promise<ClaimedRow | null> {
		const isUnclaimed = or(
			isNull(eventDeliveries.claimedAt),
			lt(eventDeliveries.claimedAt, sql`now() - make_interval(secs => ${reclaimAfterSeconds})`),
		);
		const isDue = and(isNull(eventDeliveries.deadAt), lte(eventDeliveries.availableAt, sql`now()`), isUnclaimed);
		// Another worker's claim in progress is skipped, never waited for.
		const next = database
			.select({ eventId: eventDeliveries.eventId, consumer: eventDeliveries.consumer })
			.from(eventDeliveries)
			.where(isDue)
			.orderBy(asc(eventDeliveries.availableAt), asc(eventDeliveries.eventId))
			.limit(1)
			.for('update', { skipLocked: true });
		const [claimed] = await database
			.update(eventDeliveries)
			.set({ claimedAt: sql`now()`, attempts: sql`${eventDeliveries.attempts} + 1` })
			.where(sql`(${eventDeliveries.eventId}, ${eventDeliveries.consumer}) in (${next})`)
			.returning({ eventId: eventDeliveries.eventId, consumer: eventDeliveries.consumer, attempts: eventDeliveries.attempts });

		if (claimed === undefined) {
			return null;
		}

		return { eventId: domainEventIdSchema.parse(claimed.eventId), consumer: claimed.consumer, attempts: claimed.attempts };
	}

	async function complete(delivery: ClaimedDelivery): Promise<void> {
		await database.delete(eventDeliveries).where(isDelivery(delivery));
	}

	async function retryLater(delivery: ClaimedDelivery, delaySeconds: number, error: string): Promise<void> {
		const released = { claimedAt: null, availableAt: sql`now() + make_interval(secs => ${delaySeconds})`, lastError: error };

		await database.update(eventDeliveries).set(released).where(isDelivery(delivery));
	}

	function setAside(delivery: ClaimedDelivery, error: string): Promise<void> {
		return markDead(delivery, error);
	}

	async function markDead(delivery: DeliveryKey, error: string): Promise<void> {
		await database
			.update(eventDeliveries)
			.set({ claimedAt: null, deadAt: sql`now()`, lastError: error })
			.where(isDelivery(delivery));
	}
}

function isDelivery(key: DeliveryKey) {
	return and(eq(eventDeliveries.eventId, key.eventId), eq(eventDeliveries.consumer, key.consumer));
}
