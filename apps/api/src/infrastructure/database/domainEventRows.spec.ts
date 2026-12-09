import { describe, expect, it } from 'vitest';

import { copyJobIdSchema, rewindJobIdSchema, type DomainEventType } from '@archeion/shared';

import type { DomainEvent, DomainEventOf } from '../../application/shared/domainEvents';
import { accountLinkIdSchema } from '../../domain/users/accountLinkId';
import { toDomainEvent } from './domainEventRows';
import { toNodeId, toUserId } from './rowMapping';

const ownerId = toUserId('0193a1b2-0000-7000-8000-000000000001');
const fileId = toNodeId('0193a1b2-0000-7000-8000-000000000002');
const folderId = toNodeId('0193a1b2-0000-7000-8000-000000000003');
const copyJobId = copyJobIdSchema.parse('0193a1b2-0000-7000-8000-000000000004');
const rewindJobId = rewindJobIdSchema.parse('0193a1b2-0000-7000-8000-000000000005');
const linkId = accountLinkIdSchema.parse('0193a1b2-0000-7000-8000-000000000006');

// One of each, so a new type of event cannot be published without being read back.
const SAMPLES: { readonly [T in DomainEventType]: DomainEventOf<T> } = {
	folder_created: { type: 'folder_created', ownerId, folderId, parentId: folderId, name: 'Viagem' },
	item_renamed: { type: 'item_renamed', ownerId, nodeId: fileId, parentId: folderId, name: 'roteiro.pdf' },
	items_moved: { type: 'items_moved', ownerId, nodeIds: [fileId], fromFolderIds: [folderId], toFolderId: folderId },
	items_trashed: { type: 'items_trashed', ownerId, nodeIds: [fileId], fromFolderIds: [folderId] },
	items_restored: { type: 'items_restored', ownerId, nodeIds: [fileId], overwrittenIds: [], toFolderIds: [folderId] },
	items_deleted: { type: 'items_deleted', ownerId, count: 3 },
	file_uploaded: {
		type: 'file_uploaded',
		ownerId,
		fileId,
		folderId,
		name: 'nota.pdf',
		arrival: 'received',
		category: 'document',
		sizeBytes: 10,
	},
	item_copied: { type: 'item_copied', ownerId, nodeId: folderId, folderId, name: 'Viagem (2)', copyJobId },
	copy_progressed: { type: 'copy_progressed', ownerId, copyJobId, folderId },
	copy_finished: { type: 'copy_finished', ownerId, copyJobId, folderId },
	file_version_restored: { type: 'file_version_restored', ownerId, fileId, folderId },
	folder_rewound: {
		type: 'folder_rewound',
		ownerId,
		folderId,
		rewoundTo: new Date('2026-12-01T10:00:00.000Z'),
		rewindJobId,
	},
	rewind_failed: { type: 'rewind_failed', ownerId, folderId, rewindJobId },
	share_link_created: { type: 'share_link_created', ownerId, fileId, hasPassword: true, expiresInSeconds: 60 },
	share_link_revoked: { type: 'share_link_revoked', ownerId, fileId },
	account_link_created: { type: 'account_link_created', ownerId, linkId, language: 'pt-BR' },
	sign_up_address_taken: { type: 'sign_up_address_taken', ownerId, language: 'en' },
	email_change_address_taken: { type: 'email_change_address_taken', ownerId, language: 'en' },
	email_changed: { type: 'email_changed', ownerId, previousEmail: 'ana@example.com', language: 'en' },
	password_changed: { type: 'password_changed', ownerId, language: 'pt-BR' },
};

// As the publisher stores it: the payload through JSON, as jsonb keeps it.
function stored(event: DomainEvent): { readonly type: string; readonly ownerId: string; readonly payload: unknown } {
	const { type, ownerId: owner, ...payload } = event;

	return { type, ownerId: owner, payload: JSON.parse(JSON.stringify(payload)) };
}

describe('toDomainEvent', () => {
	it.each(Object.values(SAMPLES))('reads a stored $type back as it was published', (event) => {
		expect(toDomainEvent(stored(event))).toEqual(event);
	});

	it('refuses a row that makes no event the app knows', () => {
		expect(() => toDomainEvent({ type: 'folder_created', ownerId, payload: { folderId } })).toThrow();
		expect(() => toDomainEvent({ type: 'unknown', ownerId, payload: {} })).toThrow();
	});
});
