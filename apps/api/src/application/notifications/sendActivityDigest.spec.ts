import { describe, expect, it } from 'vitest';

import { MS_PER_DAY, nodeIdSchema, userIdSchema } from '@archeion/shared';

import type { StoredFile } from '../../domain/nodes/node';
import { storageKeySchema } from '../../domain/nodes/storageKey';
import type { User } from '../../domain/users/user';
import type { LocatedEntry } from '../shared/located';
import type { ActivityDigest, EmailSender } from './emailSender';
import type { FilesReceived, LinkOpenings, NotificationReads } from './notificationReads';
import { buildSendActivityDigest } from './sendActivityDigest';

const NOW = new Date('2026-11-15T08:00:00.000Z');
const HOUR_MS = 60 * 60 * 1000;
const ANA: User = {
	id: userIdSchema.parse('01900000-0000-7000-8000-0000000000aa'),
	email: 'ana@example.com',
	rootFolderId: nodeIdSchema.parse('01900000-0000-7000-8000-000000000001'),
};
const HOME = { id: nodeIdSchema.parse('01900000-0000-7000-8000-000000000003'), name: 'Casa', isRoot: false };

type DigestRun = {
	readonly sent: ActivityDigest[];
	readonly sinceAsked: Date[];
	readonly send: () => Promise<boolean>;
};

type Activity = {
	readonly openings?: ReadonlyArray<LinkOpenings>;
	readonly received?: ReadonlyArray<FilesReceived>;
	readonly expiring?: ReadonlyArray<LocatedEntry<null> & { readonly expiresAt: Date }>;
};

function located(): LocatedEntry<null> {
	const file: StoredFile = {
		kind: 'file',
		id: nodeIdSchema.parse('01900000-0000-7000-8000-000000000009'),
		ownerId: ANA.id,
		parentId: HOME.id,
		name: 'contrato.pdf',
		sizeBytes: 10,
		contentType: 'application/pdf',
		storageKey: storageKeySchema.parse('01900000-0000-7000-8000-0000000000bb'),
		createdAt: NOW,
		updatedAt: NOW,
		starredAt: null,
	};

	return { node: file, location: HOME, sharedUntil: null, sortKey: null };
}

function digestWith(activity: Activity): DigestRun {
	const sent: ActivityDigest[] = [];
	const sinceAsked: Date[] = [];
	const views: NotificationReads = {
		listLinkOpenings: (_ownerId, since) => {
			sinceAsked.push(since);

			return Promise.resolve(activity.openings ?? []);
		},
		listFilesReceived: () => Promise.resolve(activity.received ?? []),
		listAlbumOpenings: () => Promise.resolve([]),
		listExpiringLinks: () => Promise.resolve(activity.expiring ?? []),
		listEndingUploadLinks: () => Promise.resolve([]),
		listDueDocuments: () => Promise.resolve([]),
	};
	const emails: EmailSender = {
		sendActivityDigest: (digest) => {
			sent.push(digest);

			return Promise.resolve();
		},
	};
	const sendActivityDigest = buildSendActivityDigest({ views, emails, clock: () => NOW });

	return { sent, sinceAsked, send: () => sendActivityDigest({ owner: ANA }) };
}

describe('sendActivityDigest', () => {
	it('tells what happened since the day before and what asks for something soon', async () => {
		const lastAt = new Date(NOW.getTime() - HOUR_MS);
		const expiresAt = new Date(NOW.getTime() + HOUR_MS);
		const { sent, sinceAsked, send } = digestWith({
			received: [{ folder: HOME, count: 2, lastAt }],
			expiring: [{ ...located(), expiresAt }],
		});
		const since = new Date(NOW.getTime() - MS_PER_DAY);

		await expect(send()).resolves.toBe(true);
		expect(sinceAsked).toEqual([since]);
		expect(sent).toEqual([
			{
				to: ANA.email,
				since,
				happened: [{ kind: 'filesReceived', folder: HOME, count: 2, at: lastAt }],
				upcoming: [{ kind: 'linkExpiring', item: { ...located(), expiresAt }, at: expiresAt }],
			},
		]);
	});

	it('sends nothing when nothing happened nor asks for anything', async () => {
		const { sent, send } = digestWith({});

		await expect(send()).resolves.toBe(false);
		expect(sent).toEqual([]);
	});
});
