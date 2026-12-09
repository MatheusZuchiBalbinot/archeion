import { describe, expect, it } from 'vitest';

import { userIdSchema } from '@archeion/shared';

import { createLogProductEvents } from './logProductEvents';

const ANA = userIdSchema.parse('01900000-0000-7000-8000-0000000000aa');
const BRUNO = userIdSchema.parse('01900000-0000-7000-8000-0000000000bb');
const SALT_SECRET = 'test-events-secret-of-at-least-32-characters';

function recorder(): { readonly lines: Array<Record<string, unknown>>; readonly info: (fields: object) => void } {
	const lines: Array<Record<string, unknown>> = [];

	return { lines, info: (fields) => lines.push({ ...fields }) };
}

describe('the product events log', () => {
	it('counts a person within a day without saying who, and not across days', () => {
		const log = recorder();
		let today = new Date('2026-11-04T10:00:00Z');
		const events = createLogProductEvents({ logger: log, saltSecret: SALT_SECRET, now: () => today });
		const preview = { name: 'file_previewed', category: 'document' } as const;

		events.record({ ...preview, ownerId: ANA });
		events.record({ ...preview, ownerId: ANA });
		events.record({ ...preview, ownerId: BRUNO });
		today = new Date('2026-11-05T10:00:00Z');
		events.record({ ...preview, ownerId: ANA });

		const [first, again, other, nextDay] = log.lines.map((line) => line['owner_day_hash']);

		expect(first).toBe(again);
		expect(other).not.toBe(first);
		expect(nextDay).not.toBe(first);
		expect(JSON.stringify(log.lines)).not.toContain(ANA);
	});

	it('gives a person the same hash on the same day in another process, as after a restart', () => {
		const today = new Date('2026-11-04T10:00:00Z');
		const before = recorder();
		const after = recorder();
		const preview = { name: 'file_previewed', category: 'document', ownerId: ANA } as const;

		createLogProductEvents({ logger: before, saltSecret: SALT_SECRET, now: () => today }).record(preview);
		createLogProductEvents({ logger: after, saltSecret: SALT_SECRET, now: () => today }).record(preview);

		expect(after.lines[0]?.['owner_day_hash']).toBe(before.lines[0]?.['owner_day_hash']);
	});

	it('puts sizes and link durations in buckets, never the exact figure', () => {
		const log = recorder();
		const events = createLogProductEvents({ logger: log, saltSecret: SALT_SECRET });

		events.record({ name: 'file_uploaded', ownerId: ANA, category: 'image', sizeBytes: 4_321_987, byLink: true });
		events.record({ name: 'share_link_created', ownerId: ANA, hasPassword: false, expiresInSeconds: 3 * 86_400 });

		expect(log.lines[0]).toMatchObject({
			event: 'file_uploaded',
			category: 'image',
			size_bucket: 'under_10mb',
			by_link: true,
		});
		expect(log.lines[1]).toMatchObject({
			event: 'share_link_created',
			has_password: false,
			expiry_bucket: 'up_to_a_week',
		});
		expect(JSON.stringify(log.lines)).not.toContain('4321987');
	});

	it('makes each line a CloudWatch metric by event, with the owner kept out of the dimensions', () => {
		const log = recorder();
		const today = new Date('2026-11-04T10:00:00Z');
		const events = createLogProductEvents({ logger: log, saltSecret: SALT_SECRET, now: () => today });

		events.record({ name: 'search_performed', ownerId: ANA, scope: 'content', hasResults: true });

		expect(log.lines[0]).toMatchObject({
			event: 'search_performed',
			count: 1,
			_aws: {
				Timestamp: today.getTime(),
				CloudWatchMetrics: [
					{ Namespace: 'Archeion/Product', Dimensions: [['event']], Metrics: [{ Name: 'count', Unit: 'Count' }] },
				],
			},
		});
	});
});
