import { describe, expect, it } from 'vitest';

import { collectionIdSchema, nodeIdSchema, userIdSchema } from '@archeion/shared';

import type { StoredFile } from '../../domain/nodes/node';
import { storageKeySchema } from '../../domain/nodes/storageKey';
import type { LocatedEntry } from '../shared/located';
import { buildNotifications, EXPIRING_NOTICE_MS, type NotificationSources } from './notifications';

const HOUR_MS = 60 * 60 * 1000;
const SEEN_AT = new Date('2026-10-30T12:00:00.000Z');
const COLLECTION_ID = collectionIdSchema.parse('01900000-0000-7000-8000-0000000000c1');
const HOME = { id: nodeIdSchema.parse('01900000-0000-7000-8000-000000000003'), name: 'Casa', isRoot: false };

function located(tag: number): LocatedEntry<null> {
	const file: StoredFile = {
		kind: 'file',
		id: nodeIdSchema.parse(`01900000-0000-7000-8000-${String(tag).padStart(12, '0')}`),
		ownerId: userIdSchema.parse('01900000-0000-7000-8000-0000000000aa'),
		parentId: HOME.id,
		name: `arquivo ${String(tag)}.pdf`,
		sizeBytes: 10,
		contentType: 'application/pdf',
		storageKey: storageKeySchema.parse('01900000-0000-7000-8000-0000000000bb'),
		createdAt: SEEN_AT,
		updatedAt: SEEN_AT,
		starredAt: null,
	};

	return { node: file, location: HOME, sharedUntil: null, sortKey: null };
}

describe('buildNotifications', () => {
	it('puts the links about to end first, then what happened, newest first, new after the last look', () => {
		const older = new Date(SEEN_AT.getTime() - HOUR_MS);
		const newer = new Date(SEEN_AT.getTime() + HOUR_MS);
		const sources: NotificationSources = {
			openings: [{ ...located(1), count: 3, lastAt: older }],
			received: [{ folder: HOME, count: 2, lastAt: newer }],
			albums: [{ collection: { id: COLLECTION_ID, name: 'Viagem' }, count: 4, lastAt: SEEN_AT }],
			expiring: [{ ...located(2), expiresAt: new Date(SEEN_AT.getTime() + EXPIRING_NOTICE_MS + HOUR_MS) }],
			endingUploads: [],
			dueDocuments: [],
			seenAt: SEEN_AT,
		};
		const notifications = buildNotifications(sources);

		expect(notifications.map((notice) => [notice.kind, notice.isUnread])).toEqual([
			['linkExpiring', true],
			['filesReceived', true],
			['albumOpened', false],
			['linkOpened', false],
		]);
	});

	it('counts a link’s end as old news once it came within the notice before the last look', () => {
		const sources: NotificationSources = {
			openings: [],
			received: [],
			albums: [],
			expiring: [{ ...located(2), expiresAt: new Date(SEEN_AT.getTime() + HOUR_MS) }],
			endingUploads: [],
			dueDocuments: [],
			seenAt: SEEN_AT,
		};
		const notifications = buildNotifications(sources);

		expect(notifications[0]?.isUnread).toBe(false);
	});

	it('takes everything as new before the first look', () => {
		const sources: NotificationSources = {
			openings: [{ ...located(1), count: 1, lastAt: SEEN_AT }],
			received: [],
			albums: [],
			expiring: [],
			endingUploads: [],
			dueDocuments: [],
			seenAt: null,
		};
		const notifications = buildNotifications(sources);

		expect(notifications[0]?.isUnread).toBe(true);
	});

	it('puts a document falling due among what asks for something, new once it came within the notice', () => {
		const item = located(9);
		const notices = buildNotifications({
			openings: [],
			received: [],
			albums: [],
			expiring: [],
			endingUploads: [],
			dueDocuments: [{ ...item, dueDate: '2026-11-10' }],
			seenAt: new Date('2026-11-06T12:00:00.000Z'),
		});

		expect(notices).toEqual([{ kind: 'documentDue', item, dueDate: '2026-11-10', at: new Date('2026-11-10T00:00:00.000Z'), isUnread: true }]);
	});
});
