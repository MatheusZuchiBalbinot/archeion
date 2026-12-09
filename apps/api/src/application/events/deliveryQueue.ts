import type { DomainEventId } from '../../domain/events/domainEventId';
import type { DomainEvent } from '../shared/domainEvents';
import type { EventConsumer } from './subscriptions';

export type ClaimedDelivery = {
	readonly eventId: DomainEventId;
	readonly consumer: EventConsumer;
	readonly event: DomainEvent;
	// The tries so far, this one counted.
	readonly attempts: number;
};

/** One per consumer of each event, taken by one worker at a time. */
export interface DeliveryQueue {
	// Or one claimed longer ago than `reclaimAfterSeconds` (a worker that stopped). An event the app cannot read back is
	// set aside, and the next one is taken.
	claimNext(reclaimAfterSeconds: number): Promise<ClaimedDelivery | null>;
	complete(delivery: ClaimedDelivery): Promise<void>;
	// Let go, to be taken again once `delaySeconds` have passed.
	retryLater(delivery: ClaimedDelivery, delaySeconds: number, error: string): Promise<void>;
	// Past its tries: kept for whoever looks into it, never taken again.
	setAside(delivery: ClaimedDelivery, error: string): Promise<void>;
}
