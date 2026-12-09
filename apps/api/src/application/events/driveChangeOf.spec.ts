import { describe, expect, it } from 'vitest';

import { copyJobIdSchema, nodeIdSchema, rewindJobIdSchema, userIdSchema, type NodeId } from '@archeion/shared';

import { accountLinkIdSchema } from '../../domain/users/accountLinkId';
import { driveChangeOf } from './driveChangeOf';

const ownerId = userIdSchema.parse('0193a1b2-0000-7000-8000-000000000001');
const fileId = nodeIdOf(2);
const folderId = nodeIdOf(3);
const parentId = nodeIdOf(4);
const otherFolderId = nodeIdOf(5);
const copyJobId = copyJobIdSchema.parse('0193a1b2-0000-7000-8000-000000000006');
const rewindJobId = rewindJobIdSchema.parse('0193a1b2-0000-7000-8000-000000000007');

function nodeIdOf(n: number): NodeId {
	return nodeIdSchema.parse(`0193a1b2-0000-7000-8000-00000000000${n}`);
}

describe('driveChangeOf', () => {
	it('names the folder whose listing changed', () => {
		expect(driveChangeOf({ type: 'folder_created', ownerId, folderId, parentId, name: 'Viagem' })).toEqual({
			type: 'folder_created',
			folderIds: [parentId],
			jobId: null,
		});
	});

	it('names every folder a move touched, once each', () => {
		const event = driveChangeOf({
			type: 'items_moved',
			ownerId,
			nodeIds: [fileId],
			fromFolderIds: [parentId, parentId],
			toFolderId: otherFolderId,
		});

		expect(event).toEqual({ type: 'items_moved', folderIds: [parentId, otherFolderId], jobId: null });
	});

	it('carries the job of a copy or a rewind, for the page that waits on it', () => {
		expect(driveChangeOf({ type: 'copy_progressed', ownerId, copyJobId, folderId })).toEqual({
			type: 'copy_progressed',
			folderIds: [folderId],
			jobId: copyJobId,
		});
		expect(driveChangeOf({ type: 'rewind_failed', ownerId, folderId, rewindJobId })).toEqual({
			type: 'rewind_failed',
			folderIds: [folderId],
			jobId: rewindJobId,
		});
	});

	it('names no folder when the event does not know one', () => {
		expect(driveChangeOf({ type: 'items_deleted', ownerId, count: 2 })).toEqual({
			type: 'items_deleted',
			folderIds: [],
			jobId: null,
		});
		expect(
			driveChangeOf({ type: 'share_link_created', ownerId, fileId, hasPassword: true, expiresInSeconds: 60 }),
		).toEqual({
			type: 'share_link_created',
			folderIds: [],
			jobId: null,
		});
	});

	it('keeps what happened to the account away from the pages', () => {
		const accountEvents = [
			driveChangeOf({
				type: 'account_link_created',
				ownerId,
				linkId: accountLinkIdSchema.parse(fileId),
				language: 'en',
			}),
			driveChangeOf({ type: 'email_changed', ownerId, previousEmail: 'old@example.com', language: 'en' }),
			driveChangeOf({ type: 'password_changed', ownerId, language: 'pt-BR' }),
		];

		expect(accountEvents).toEqual([null, null, null]);
	});
});
