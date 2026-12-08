import type { DomainEventId } from '../../domain/events/domainEventId';
import type { DomainEvent } from '../shared/domainEvents';
import type { EventConsumer } from './subscriptions';

// An event taken to be handed to one consumer.
export type ClaimedDelivery = {
	readonly eventId: DomainEventId;
	readonly consumer: EventConsumer;
	readonly event: DomainEvent;
	// The tries so far, this one counted.
	readonly attempts: number;
};

/**
 * The deliveries waiting: one per consumer of each event, taken by one worker at a time.
 */
export interface DeliveryQueue {
	// The oldest one due, claimed: one that waits no more, or one claimed longer ago than
	// `reclaimAfterSeconds` (a worker that stopped). Null when none is due. An event the app cannot
	// read back is set aside, and the next one is taken.
	claimNext(reclaimAfterSeconds: number): Promise<ClaimedDelivery | null>;
	// Handed over: it leaves the queue.
	complete(delivery: ClaimedDelivery): Promise<void>;
	// Let go, to be taken again once `delaySeconds` have passed.
	retryLater(delivery: ClaimedDelivery, delaySeconds: number, error: string): Promise<void>;
	// Past its tries: kept for whoever looks into it, never taken again.
	setAside(delivery: ClaimedDelivery, error: string): Promise<void>;
}
