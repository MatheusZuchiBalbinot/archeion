import { createHash, randomBytes } from 'node:crypto';

import type { UserId } from '@archeion/shared';

import type { ProductEvent, ProductEvents } from '../../application/shared/productEvents';
import { assertUnreachable } from '../../lib/assertUnreachable';

// The part of a logger the events go to; pino's fits.
export type EventLogger = {
	info(fields: object, message: string): void;
};

type EventFields = Readonly<Record<string, string | boolean>>;

const SALT_BYTES = 16;
const OWNER_HASH_CHARS = 16;
const SMALL_FILE_BYTES = 1_000_000;
const MEDIUM_FILE_BYTES = 10_000_000;
const DAY_SECONDS = 86_400;
const WEEK_SECONDS = 7 * DAY_SECONDS;
const MESSAGE = 'product event';

/**
 * One structured log line per event, for the log queries to count. The owner goes as a hash of the
 * id with a salt that lives one day and only in memory: people can be counted per day, not followed
 * across days. Sizes and durations go in buckets, never as the exact figure.
 */
export function createLogProductEvents(logger: EventLogger, now: () => Date = () => new Date()): ProductEvents {
	let salt = { day: '', bytes: randomBytes(SALT_BYTES) };

	function ownerDayHash(ownerId: UserId): string {
		const day = now().toISOString().slice(0, 10);

		if (salt.day !== day) {
			salt = { day, bytes: randomBytes(SALT_BYTES) };
		}

		return createHash('sha256').update(salt.bytes).update(ownerId).digest('hex').slice(0, OWNER_HASH_CHARS);
	}

	return {
		record(event: ProductEvent): void {
			logger.info({ event: event.name, owner_day_hash: ownerDayHash(event.ownerId), ...fieldsOf(event) }, MESSAGE);
		},
	};
}

function fieldsOf(event: ProductEvent): EventFields {
	switch (event.name) {
		case 'file_uploaded':
			return { category: event.category, size_bucket: sizeBucketOf(event.sizeBytes), by_link: event.byLink };
		case 'file_previewed':
			return { category: event.category };
		case 'search_performed':
			return { scope: event.scope, has_results: event.hasResults };
		case 'share_link_created':
			return { has_password: event.hasPassword, expiry_bucket: expiryBucketOf(event.expiresInSeconds) };
		case 'ai_request_failed':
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
