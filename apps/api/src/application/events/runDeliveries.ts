import { MAX_DELIVERY_ATTEMPTS, QUEUE_RECLAIM_AFTER_SECONDS } from '../../constants/archeion';
import type { DomainEventId } from '../../domain/events/domainEventId';
import { lastErrorOf } from '../../domain/queues/lastErrorOf';
import { retryDelaySeconds } from '../../domain/queues/retryDelay';
import type { DomainEvent } from '../shared/domainEvents';
import type { ClaimedDelivery, DeliveryQueue } from './deliveryQueue';
import type { EventConsumer } from './subscriptions';

// What one consumer does with an event. It may run more than once for the same event: a worker can
// stop after handing it over and before the queue hears of it.
export type EventHandler = (event: DomainEvent) => Promise<void>;

export type EventHandlers = Readonly<Record<EventConsumer, EventHandler>>;

export type RunDeliveriesDependencies = {
	readonly deliveries: DeliveryQueue;
	readonly handlers: EventHandlers;
};

export type DeliveryRun =
	| { readonly status: 'idle' }
	| { readonly status: 'done'; readonly consumer: EventConsumer }
	| {
			readonly status: 'failed';
			readonly consumer: EventConsumer;
			readonly eventId: DomainEventId;
			readonly error: unknown;
			// Past its tries: it waits for nobody now.
			readonly isSetAside: boolean;
	  };

// Hands over the oldest delivery due, if any; the worker calls it in rounds.
export type RunDeliveries = () => Promise<DeliveryRun>;

/**
 * Hands each event to the consumers that hear it, one delivery at a time. One that fails is tried
 * again later, waiting longer after each failure, and set aside past its tries; the others go on.
 */
export function buildRunDeliveries({ deliveries, handlers }: RunDeliveriesDependencies): RunDeliveries {
	return async function runDeliveries(): Promise<DeliveryRun> {
		const delivery = await deliveries.claimNext(QUEUE_RECLAIM_AFTER_SECONDS);

		if (delivery === null) {
			return { status: 'idle' };
		}

		// Its worker stopped each time it handed it over: handing it once more would stop this one too.
		if (delivery.attempts > MAX_DELIVERY_ATTEMPTS) {
			return fail(delivery, new Error(`Delivery stopped its worker ${String(MAX_DELIVERY_ATTEMPTS)} times`));
		}

		try {
			await handlers[delivery.consumer](delivery.event);
		} catch (error) {
			return fail(delivery, error);
		}

		await deliveries.complete(delivery);

		return { status: 'done', consumer: delivery.consumer };
	};

	async function fail(delivery: ClaimedDelivery, error: unknown): Promise<DeliveryRun> {
		const message = lastErrorOf(error);
		const isSetAside = delivery.attempts >= MAX_DELIVERY_ATTEMPTS;
		const failed: DeliveryRun = { status: 'failed', consumer: delivery.consumer, eventId: delivery.eventId, error, isSetAside };

		if (isSetAside) {
			await deliveries.setAside(delivery, message);

			return failed;
		}

		await deliveries.retryLater(delivery, retryDelaySeconds(delivery.attempts), message);

		return failed;
	}
}
