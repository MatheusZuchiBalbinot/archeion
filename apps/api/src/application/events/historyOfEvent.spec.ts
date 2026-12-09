import { describe, expect, it } from 'vitest';

import { copyJobIdSchema, nodeIdSchema, rewindJobIdSchema, userIdSchema, type NodeId } from '@archeion/shared';

import { accountLinkIdSchema } from '../../domain/users/accountLinkId';
import { historyOfEvent } from './historyOfEvent';

const ownerId = userIdSchema.parse('0193a1b2-0000-7000-8000-000000000001');
const fileId = nodeIdOf(2);
const folderId = nodeIdOf(3);
const otherId = nodeIdOf(4);
const parentId = nodeIdOf(5);
const copyJobId = copyJobIdSchema.parse('0193a1b2-0000-7000-8000-000000000006');
const rewindJobId = rewindJobIdSchema.parse('0193a1b2-0000-7000-8000-000000000007');

function nodeIdOf(n: number): NodeId {
	return nodeIdSchema.parse(`0193a1b2-0000-7000-8000-00000000000${n}`);
}

describe('historyOfEvent', () => {
	it('writes a created line with the name of a new folder', () => {
		expect(historyOfEvent({ type: 'folder_created', ownerId, folderId, parentId, name: 'Viagem' })).toEqual([
			{ kind: 'created', ownerId, nodeId: folderId, name: 'Viagem' },
		]);
	});

	it('writes a renamed line with the new name', () => {
		expect(historyOfEvent({ type: 'item_renamed', ownerId, nodeId: fileId, parentId, name: 'roteiro.pdf' })).toEqual([
			{ kind: 'renamed', ownerId, nodeId: fileId, name: 'roteiro.pdf' },
		]);
	});

	it('writes a moved line for each item moved, pointing at where it went', () => {
		const moved = historyOfEvent({
			type: 'items_moved',
			ownerId,
			nodeIds: [fileId, otherId],
			fromFolderIds: [parentId],
			toFolderId: folderId,
		});

		expect(moved).toEqual([
			{ kind: 'moved', ownerId, nodeId: fileId, folderId },
			{ kind: 'moved', ownerId, nodeId: otherId, folderId },
		]);
	});

	it('writes a trashed line only for the items sent', () => {
		expect(historyOfEvent({ type: 'items_trashed', ownerId, nodeIds: [folderId], fromFolderIds: [parentId] })).toEqual([
			{ kind: 'trashed', ownerId, nodeId: folderId },
		]);
	});

	it('writes a restored line for each item back, and a trashed one for each item that was in its way', () => {
		const restored = historyOfEvent({
			type: 'items_restored',
			ownerId,
			nodeIds: [fileId],
			overwrittenIds: [otherId],
			toFolderIds: [parentId],
		});

		expect(restored).toEqual([
			{ kind: 'restored', ownerId, nodeId: fileId },
			{ kind: 'trashed', ownerId, nodeId: otherId },
		]);
	});

	it('tells how a file arrived: created, updated or received, with its name', () => {
		const arrivals = (['created', 'updated', 'received'] as const).map((arrival) =>
			historyOfEvent({
				type: 'file_uploaded',
				ownerId,
				fileId,
				folderId,
				name: 'nota.pdf',
				arrival,
				category: 'document',
				sizeBytes: 10,
			}),
		);

		expect(arrivals).toEqual([
			[{ kind: 'created', ownerId, nodeId: fileId, name: 'nota.pdf' }],
			[{ kind: 'updated', ownerId, nodeId: fileId }],
			[{ kind: 'received', ownerId, nodeId: fileId, name: 'nota.pdf' }],
		]);
	});

	it('writes a created line for a copy, file or folder', () => {
		expect(
			historyOfEvent({
				type: 'item_copied',
				ownerId,
				nodeId: folderId,
				folderId: parentId,
				name: 'Viagem (2)',
				copyJobId,
			}),
		).toEqual([{ kind: 'created', ownerId, nodeId: folderId, name: 'Viagem (2)' }]);
	});

	it('writes an updated line for a version brought back, and a rewound one with the moment', () => {
		const rewoundTo = new Date('2026-12-01T10:00:00Z');

		expect(historyOfEvent({ type: 'file_version_restored', ownerId, fileId, folderId })).toEqual([
			{ kind: 'updated', ownerId, nodeId: fileId },
		]);
		expect(historyOfEvent({ type: 'folder_rewound', ownerId, folderId, rewoundTo, rewindJobId })).toEqual([
			{ kind: 'rewound', ownerId, nodeId: folderId, rewoundTo },
		]);
	});

	it('writes shared and unshared lines for a file’s links', () => {
		expect(
			historyOfEvent({ type: 'share_link_created', ownerId, fileId, hasPassword: false, expiresInSeconds: 60 }),
		).toEqual([{ kind: 'shared', ownerId, nodeId: fileId }]);
		expect(historyOfEvent({ type: 'share_link_revoked', ownerId, fileId })).toEqual([
			{ kind: 'unshared', ownerId, nodeId: fileId },
		]);
	});

	it('writes nothing for what no item’s history tells', () => {
		const silent = [
			historyOfEvent({ type: 'items_deleted', ownerId, count: 3 }),
			historyOfEvent({ type: 'copy_progressed', ownerId, copyJobId, folderId }),
			historyOfEvent({ type: 'copy_finished', ownerId, copyJobId, folderId }),
			historyOfEvent({ type: 'rewind_failed', ownerId, folderId, rewindJobId }),
			historyOfEvent({
				type: 'account_link_created',
				ownerId,
				linkId: accountLinkIdSchema.parse(folderId),
				language: 'en',
			}),
			historyOfEvent({ type: 'password_changed', ownerId, language: 'en' }),
		];

		expect(silent.flat()).toEqual([]);
	});
});
