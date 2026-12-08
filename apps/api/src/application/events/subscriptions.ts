import { DOMAIN_EVENT_TYPE, type DomainEventType } from '@archeion/shared';

import { EVENT_CONSUMERS } from '../../constants/archeion';

export type EventConsumer = (typeof EVENT_CONSUMERS)[number];

// The events each consumer hears: publishing one makes a delivery for each consumer listed here.
export const CONSUMER_EVENTS: Readonly<Record<EventConsumer, ReadonlyArray<DomainEventType>>> = {
	account_email: [
		DOMAIN_EVENT_TYPE.account_link_created,
		DOMAIN_EVENT_TYPE.sign_up_address_taken,
		DOMAIN_EVENT_TYPE.email_change_address_taken,
		DOMAIN_EVENT_TYPE.email_changed,
		DOMAIN_EVENT_TYPE.password_changed,
	],
	product_metrics: [DOMAIN_EVENT_TYPE.file_uploaded, DOMAIN_EVENT_TYPE.share_link_created],
};

export function consumersOf(type: DomainEventType): ReadonlyArray<EventConsumer> {
	return EVENT_CONSUMERS.filter((consumer) => CONSUMER_EVENTS[consumer].includes(type));
}
