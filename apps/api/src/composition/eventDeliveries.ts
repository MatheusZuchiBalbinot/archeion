import type { AccountMailer } from '../application/auth/accountMailer';
import { capEmailsPerAddress } from '../application/auth/capEmailsPerAddress';
import { buildDeliverAccountEmail } from '../application/auth/deliverAccountEmail';
import { buildRecordProductMetrics } from '../application/events/recordProductMetrics';
import { buildRunDeliveries, type RunDeliveries } from '../application/events/runDeliveries';
import type { FailureLog } from '../application/shared/failureLog';
import type { ProductEvents } from '../application/shared/productEvents';
import type { Repositories } from './repositories';

export type EventHandlerAdapters = {
	// Where the account emails go: a mail server, or the log where there is none.
	readonly mailer: AccountMailer;
	readonly productEvents: ProductEvents;
	readonly failureLog: FailureLog;
};

/**
 * Hands the domain events to their consumers: the worker runs it, and the tests the same, with a
 * mailer that keeps what it was given.
 */
export function buildEventDeliveries(repositories: Repositories, adapters: EventHandlerAdapters): RunDeliveries {
	const { accounts, accountLinks, failedPasswordTries, deliveries } = repositories;
	const mailer = capEmailsPerAddress(adapters.mailer, failedPasswordTries, adapters.failureLog);
	const handlers = {
		account_email: buildDeliverAccountEmail({ accounts, accountLinks, mailer }),
		product_metrics: buildRecordProductMetrics(adapters.productEvents),
	};

	return buildRunDeliveries({ deliveries, handlers });
}
