import { createHash, createHmac } from 'node:crypto';

import type { UserId } from '@archeion/shared';

import type { ProductEvent, ProductEvents } from '../../application/shared/productEvents';
import { PRODUCT_EVENT } from '../../constants/archeion';
import { assertUnreachable } from '../../lib/assertUnreachable';

// The part of a logger the events go to; pino's fits.
export type EventLogger = {
	info(fields: object, message: string): void;
};

export type LogProductEventsInput = {
	readonly logger: EventLogger;
	// The secret each day's salt is drawn from.
	readonly saltSecret: string;
	readonly now?: () => Date;
};

type EventFields = Readonly<Record<string, string | boolean>>;

const OWNER_HASH_CHARS = 16;
const SMALL_FILE_BYTES = 1_000_000;
const MEDIUM_FILE_BYTES = 10_000_000;
const DAY_SECONDS = 86_400;
const WEEK_SECONDS = 7 * DAY_SECONDS;
const MESSAGE = 'product event';
// CloudWatch's embedded metric format: the log line itself declares the metric, so no SDK call is
// made. The only dimension is the event's name; the owner's hash would make one metric per person.
const METRIC_NAMESPACE = 'Archeion/Product';
const METRIC_NAME = 'count';
const METRIC_DIMENSIONS = [['event']];
const METRIC_UNIT = 'Count';

/**
 * One structured log line per event, for the log queries to count and for CloudWatch to read as a
 * metric. The owner goes as a hash of the id with a salt of the day, drawn from a secret: the same
 * in every process and across restarts, so people can be counted per day, and never followed across
 * days without the secret. Sizes and durations go in buckets, never as the exact figure.
 */
export function createLogProductEvents(input: LogProductEventsInput): ProductEvents {
	const { logger, saltSecret } = input;
	const now = input.now ?? (() => new Date());

	function ownerDayHash(ownerId: UserId): string {
		const day = now().toISOString().slice(0, 10);
		const salt = createHmac('sha256', saltSecret).update(day).digest();

		return createHash('sha256').update(salt).update(ownerId).digest('hex').slice(0, OWNER_HASH_CHARS);
	}

	return {
		record(event: ProductEvent): void {
			const fields = { event: event.name, owner_day_hash: ownerDayHash(event.ownerId), ...fieldsOf(event) };

			logger.info({ ...fields, [METRIC_NAME]: 1, _aws: metricOf(now()) }, MESSAGE);
		},
	};
}

function metricOf(at: Date) {
	const metric = { Namespace: METRIC_NAMESPACE, Dimensions: METRIC_DIMENSIONS, Metrics: [{ Name: METRIC_NAME, Unit: METRIC_UNIT }] };

	return { Timestamp: at.getTime(), CloudWatchMetrics: [metric] };
}

function fieldsOf(event: ProductEvent): EventFields {
	switch (event.name) {
		case PRODUCT_EVENT.file_uploaded:
			return { category: event.category, size_bucket: sizeBucketOf(event.sizeBytes), by_link: event.byLink };
		case PRODUCT_EVENT.file_previewed:
			return { category: event.category };
		case PRODUCT_EVENT.search_performed:
			return { scope: event.scope, has_results: event.hasResults };
		case PRODUCT_EVENT.share_link_created:
			return { has_password: event.hasPassword, expiry_bucket: expiryBucketOf(event.expiresInSeconds) };
		case PRODUCT_EVENT.ai_request_failed:
			return { code: event.code };
		default:
			return assertUnreachable(event);
	}
}

function sizeBucketOf(bytes: number): string {
	if (bytes < SMALL_FILE_BYTES) {
		return 'under_1mb';
	}

	return bytes < MEDIUM_FILE_BYTES ? 'under_10mb' : 'up_to_100mb';
}

function expiryBucketOf(seconds: number): string {
	if (seconds <= DAY_SECONDS) {
		return 'up_to_a_day';
	}

	return seconds <= WEEK_SECONDS ? 'up_to_a_week' : 'longer';
}
