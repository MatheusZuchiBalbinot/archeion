import { DOMAIN_EVENT_TYPE } from '@archeion/shared';

import { FILE_ARRIVAL, PRODUCT_EVENT } from '../../constants/archeion';
import type { DomainEvent } from '../shared/domainEvents';
import type { ProductEvent, ProductEvents } from '../shared/productEvents';
import type { EventHandler } from './runDeliveries';

/**
 * Counts what people do from the events that tell of it: a file that arrived, a link made. An event
 * delivered twice counts twice, which a count of how many owners use a feature never notices.
 */
export function buildRecordProductMetrics(productEvents: ProductEvents): EventHandler {
	return function recordProductMetrics(event: DomainEvent): Promise<void> {
		const metric = productEventOf(event);

		if (metric !== null) {
			productEvents.record(metric);
		}

		return Promise.resolve();
	};
}

function productEventOf(event: DomainEvent): ProductEvent | null {
	if (event.type === DOMAIN_EVENT_TYPE.file_uploaded) {
		const { ownerId, category, sizeBytes } = event;

		return { name: PRODUCT_EVENT.file_uploaded, ownerId, category, sizeBytes, byLink: event.arrival === FILE_ARRIVAL.received };
	}

	if (event.type === DOMAIN_EVENT_TYPE.share_link_created) {
		const { ownerId, hasPassword, expiresInSeconds } = event;

		return { name: PRODUCT_EVENT.share_link_created, ownerId, hasPassword, expiresInSeconds };
	}

	return null;
}
