import { and, eq, lt, sql, type SQL } from 'drizzle-orm';

import { NAME_CONFLICT_CHOICE, NODE_KIND, type NodeId, type UserId } from '@archeion/shared';

import type {
	MarkReadyInput,
	NewUpload,
	PendingUpload,
	PublishedUpload,
	UploadRecord,
	UploadRepository,
} from '../../application/files/uploadRepository';
import type { NewNodeEvent } from '../../application/shared/nodeEventLog';
import { STATUS, UPLOAD_OUTCOME } from '../../constants/archeion';
import { NameConflictError, VersionConflictError } from '../../domain/errors';
import { firstFreeName } from '../../domain/nodes/firstFreeName';
import type { StoredFile } from '../../domain/nodes/node';
import { storageKeySchema, type StorageKey } from '../../domain/nodes/storageKey';
import { assertUnreachable } from '../../lib/assertUnreachable';
import { isOutsideTrash, ownedBy, reachableBy } from './access';
import { lockOwner, releaseUploads, reserveUpload } from './accountUsage';
import type { Database, Executor } from './database';
import { insertNodeEvent } from './drizzleNodeEventLog';
import { dropVersionsBeyond } from './fileVersionRows';
import { findNameHolder, type NameHolderRow, type NamePlace } from './nameHolders';
import { assertOwnFolder, findOwnedFile, nodeColumns, translateNameConflict } from './nodeRows';
import { queueStoredObjects, queueUnheldObject } from './objectDeletionRows';
import { toNodeId, toStoredFile, toUserId } from './rowMapping';
import { fileVersions, nodes, uploadLinks, users } from './schema';

// The name a new upload takes, and the file it will replace when it completes.
type NameSettlement = {
	readonly name: string;
	readonly replacesId: NodeId | null;
};

type LockedPending = {
	readonly id: NodeId;
	readonly parentId: NodeId;
	readonly name: string;
	readonly sizeBytes: number;
	readonly storageKey: string;
	readonly replacesId: NodeId | null;
	readonly startedAt: Date;
};

type Replacement = {
	readonly input: MarkReadyInput;
	readonly pending: LockedPending;
	readonly file: StoredFile;
};

type PendingRow = {
	readonly id: string;
	readonly parentId: string | null;
	readonly name: string;
	readonly sizeBytes: number | null;
	readonly storageKey: string | null;
	readonly uploadExpiresAt: Date | null;
};

const pendingColumns = {
	id: nodes.id,
	parentId: nodes.parentId,
	name: nodes.name,
	sizeBytes: nodes.sizeBytes,
	storageKey: nodes.storageKey,
	uploadExpiresAt: nodes.uploadExpiresAt,
};

type ReleasedUpload = {
	readonly sizeBytes: number | null;
	readonly uploadLinkId: string | null;
};

const releasedColumns = { sizeBytes: nodes.sizeBytes, uploadLinkId: nodes.uploadLinkId };

export function createUploadRepository(database: Database): UploadRepository {
	return { createPending, findOwned, markReady, discard, releaseStale, listOwnersWithStaleUploads, releaseUnheldObject };

	async function releaseUnheldObject(ownerId: UserId, storageKey: StorageKey): Promise<void> {
		await queueUnheldObject(database, ownerId, storageKey);
	}

	async function listOwnersWithStaleUploads(staleAfterSeconds: number): Promise<ReadonlyArray<UserId>> {
		const rows = await database
			.selectDistinct({ ownerId: nodes.ownerId })
			.from(nodes)
			.where(and(eq(nodes.status, 'pending'), isPastGrace(staleAfterSeconds)));

		return rows.map((row) => toUserId(row.ownerId));
	}

	async function createPending(upload: NewUpload): Promise<PendingUpload> {
		const reservation = { ownerId: upload.ownerId, itemLimit: upload.itemLimit, quotaBytes: upload.quotaBytes, sizeBytes: upload.sizeBytes };
		const values = {
			ownerId: upload.ownerId,
			parentId: upload.parentId,
			kind: 'file' as const,
			name: upload.name,
			sizeBytes: upload.sizeBytes,
			storageKey: upload.storageKey,
			status: 'pending' as const,
			uploadExpiresAt: sql`now() + make_interval(secs => ${upload.expiresInSeconds})`,
			uploadLinkId: upload.uploadLinkId,
		};

		try {
			return await database.transaction(async (transaction) => {
				// The owner's row first, as the trash takes it: the stale uploads go under it, and no other
				// request takes the name settled below meanwhile.
				await lockOwner(transaction, upload.ownerId);
				await releaseStaleUploads(transaction, upload.ownerId, upload.staleAfterSeconds);
				await reserveUpload(transaction, reservation);
				await assertOwnFolder(transaction, upload.ownerId, upload.parentId);

				const settlement = await settleName(transaction, upload);
				const [row] = await transaction
					.insert(nodes)
					.values({ ...values, ...settlement })
					.returning(pendingColumns);

				if (row === undefined) {
					throw new Error('Inserting the upload returned no row');
				}

				return toPendingUpload(row);
			});
		} catch (error) {
			throw translateNameConflict(error);
		}
	}

	async function findOwned(ownerId: UserId, uploadId: NodeId): Promise<UploadRecord | null> {
		const isOwnFile = and(eq(nodes.id, uploadId), reachableBy(ownerId), eq(nodes.kind, 'file'), isOutsideTrash);
		const [row] = await database
			.select({ ...nodeColumns, ...pendingColumns, status: nodes.status })
			.from(nodes)
			.where(isOwnFile);

		if (row === undefined) {
			return findReplacedFile(ownerId, uploadId);
		}

		return row.status === STATUS.ready ? { status: 'ready', file: toStoredFile(row) } : toPendingUpload(row);
	}

	// An upload that became the new content of a file is gone; the version it pushed aside remembers it.
	async function findReplacedFile(ownerId: UserId, uploadId: NodeId): Promise<UploadRecord | null> {
		const isReplacedBy = and(ownedBy(ownerId, fileVersions.ownerId), eq(fileVersions.replacedByUploadId, uploadId));
		const [version] = await database.select({ fileId: fileVersions.fileId }).from(fileVersions).where(isReplacedBy);
		const file = version === undefined ? null : await findOwnedFile(database, ownerId, toNodeId(version.fileId));

		return file === null ? null : { status: 'ready', file };
	}

	function markReady(input: MarkReadyInput): Promise<PublishedUpload | null> {
		return database.transaction(async (transaction) => {
			const published = await publishPending(transaction, input);

			// With the file, in the same commit: a stop right after it never leaves a file without the
			// line that tells it arrived, which the notifications read.
			const event = published === null ? null : eventOf(input, published);

			if (event !== null) {
				await insertNodeEvent(transaction, event);
			}

			return published;
		});
	}

	async function releaseStale(ownerId: UserId, staleAfterSeconds: number): Promise<void> {
		await database.transaction(async (transaction) => {
			await lockOwner(transaction, ownerId);
			await releaseStaleUploads(transaction, ownerId, staleAfterSeconds);
		});
	}

	async function discard(ownerId: UserId, uploadId: NodeId): Promise<boolean> {
		return database.transaction(async (transaction) => {
			await lockOwner(transaction, ownerId);

			const isOwnPending = and(eq(nodes.id, uploadId), ownedBy(ownerId), eq(nodes.status, 'pending'));

			await queueStoredObjects(transaction, ownerId, isOwnPending);

			const removed = await transaction.delete(nodes).where(isOwnPending).returning(releasedColumns);

			await releaseUploads(transaction, { ownerId, items: removed.length, reservedBytes: sumSizes(removed) });
			await giveLinkSlotsBack(transaction, removed);

			return removed.length > 0;
		});
	}
}

async function publishPending(transaction: Executor, input: MarkReadyInput): Promise<PublishedUpload | null> {
	// The owner's row before the upload's, in the order the trash takes them, so the two never wait
	// on each other. A restore or another version of the same file waits, and a free name found
	// below stays free until the commit.
	await lockOwner(transaction, input.ownerId);

	const pending = await lockPending(transaction, input);

	if (pending === null) {
		return null;
	}

	if (pending.replacesId === null) {
		return { kind: 'created', file: await publishAsFile(transaction, input, pending.name) };
	}

	const file = await findReplaceable(transaction, input, pending.replacesId);

	// Both times come from the database, and a change to the file waits for the owner's row as
	// the start of the upload did: a later change has a later time.
	if (file !== null && file.updatedAt > pending.startedAt) {
		throw new VersionConflictError('The file changed after the upload started');
	}

	if (file === null) {
		const name = await freeNameFor(transaction, { ownerId: input.ownerId, parentId: pending.parentId }, pending.name);

		return { kind: 'created', file: await publishAsFile(transaction, input, name) };
	}

	return { kind: 'updated', file: await replaceContent(transaction, { input, pending, file }) };
}

function eventOf({ ownerId, newFileEvent }: MarkReadyInput, { kind, file }: PublishedUpload): NewNodeEvent | null {
	if (kind === UPLOAD_OUTCOME.updated) {
		return { kind: 'updated', ownerId, nodeId: file.id };
	}

	return newFileEvent === null ? null : { kind: newFileEvent, ownerId, nodeId: file.id, name: file.name };
}

// Locked, so a second completion of the same upload waits and then finds it no longer pending.
async function lockPending(executor: Executor, input: MarkReadyInput): Promise<LockedPending | null> {
	const isOwnPending = and(eq(nodes.id, input.uploadId), ownedBy(input.ownerId), eq(nodes.status, 'pending'), isOutsideTrash);
	const [row] = await executor
		.select({ ...pendingColumns, replacesId: nodes.replacesId, startedAt: nodes.createdAt })
		.from(nodes)
		.where(isOwnPending)
		.for('update');

	if (row === undefined) {
		return null;
	}

	const { parentId, sizeBytes, storageKey } = row;
	const isCompleteUpload = parentId !== null && sizeBytes !== null && storageKey !== null;

	if (!isCompleteUpload) {
		throw new Error(`Upload ${row.id} lacks its folder, size or storage key`);
	}

	const replacesId = row.replacesId === null ? null : toNodeId(row.replacesId);

	return { id: toNodeId(row.id), parentId: toNodeId(parentId), name: row.name, sizeBytes, storageKey, replacesId, startedAt: row.startedAt };
}

async function publishAsFile(executor: Executor, input: MarkReadyInput, name: string): Promise<StoredFile> {
	const readyValues = {
		status: 'ready' as const,
		name,
		replacesId: null,
		contentType: input.contentType,
		uploadExpiresAt: null,
		// Received: the link's slot stays taken for good.
		uploadLinkId: null,
		updatedAt: sql`now()`,
	};

	try {
		const [row] = await executor.update(nodes).set(readyValues).where(eq(nodes.id, input.uploadId)).returning(nodeColumns);

		if (row === undefined) {
			throw new Error('Publishing the upload returned no row');
		}

		const file = toStoredFile(row);
		const counters = { usedBytes: sql`${users.usedBytes} + ${file.sizeBytes}`, reservedBytes: sql`${users.reservedBytes} - ${file.sizeBytes}` };

		await executor.update(users).set(counters).where(eq(users.id, input.ownerId));

		return file;
	} catch (error) {
		throw translateNameConflict(error);
	}
}

// The file still there to take the new content: not in the trash, and of the same content type, the
// type a file keeps for life (a rename cannot change it).
async function findReplaceable(executor: Executor, input: MarkReadyInput, fileId: NodeId): Promise<StoredFile | null> {
	const file = await findOwnedFile(executor, input.ownerId, fileId);

	return file?.contentType === input.contentType ? file : null;
}

/**
 * The file takes the upload's object, and its old one becomes the newest version. The upload's row
 * goes, giving its item slot back; its bytes move from reserved to used.
 */
async function replaceContent(executor: Executor, { input, pending, file }: Replacement): Promise<StoredFile> {
	const oldContent = {
		ownerId: input.ownerId,
		fileId: file.id,
		storageKey: file.storageKey,
		sizeBytes: file.sizeBytes,
		contentType: file.contentType,
		createdAt: file.updatedAt,
		replacedByUploadId: pending.id,
	};

	await executor.insert(fileVersions).values(oldContent);
	// Before the file takes the upload's storage key, which is unique.
	await executor.delete(nodes).where(eq(nodes.id, pending.id));

	const newContent = { storageKey: pending.storageKey, sizeBytes: pending.sizeBytes, contentType: input.contentType, updatedAt: sql`now()` };
	const [row] = await executor.update(nodes).set(newContent).where(eq(nodes.id, file.id)).returning(nodeColumns);

	if (row === undefined) {
		throw new Error('Replacing the content returned no row');
	}

	const droppedBytes = await dropVersionsBeyond(executor, { ownerId: input.ownerId, fileId: file.id, keep: input.maxVersions });
	const counters = {
		itemCount: sql`${users.itemCount} - 1`,
		usedBytes: sql`${users.usedBytes} + ${pending.sizeBytes - droppedBytes}`,
		reservedBytes: sql`${users.reservedBytes} - ${pending.sizeBytes}`,
	};

	await executor.update(users).set(counters).where(eq(users.id, input.ownerId));

	return toStoredFile(row);
}

// Frees what abandoned uploads hold. Their bytes under pending/ are left to the lifecycle rule that
// deletes them after a day; a copy a completion may have left under objects/ is queued.
async function releaseStaleUploads(executor: Executor, ownerId: UserId, staleAfterSeconds: number): Promise<void> {
	const isStale = and(ownedBy(ownerId), eq(nodes.status, 'pending'), isPastGrace(staleAfterSeconds));

	await queueStoredObjects(executor, ownerId, isStale);

	const removed = await executor.delete(nodes).where(isStale).returning(releasedColumns);

	await releaseUploads(executor, { ownerId, items: removed.length, reservedBytes: sumSizes(removed) });
	await giveLinkSlotsBack(executor, removed);
}

// An upload through a link that never became a file gives the link its slot back: the link counts
// the files it received, not the tries.
async function giveLinkSlotsBack(executor: Executor, removed: ReadonlyArray<ReleasedUpload>): Promise<void> {
	const slotsByLink = new Map<string, number>();

	for (const upload of removed) {
		if (upload.uploadLinkId !== null) {
			slotsByLink.set(upload.uploadLinkId, (slotsByLink.get(upload.uploadLinkId) ?? 0) + 1);
		}
	}

	for (const [linkId, slots] of slotsByLink) {
		await executor
			.update(uploadLinks)
			.set({ filesReceived: sql`greatest(${uploadLinks.filesReceived} - ${slots}, 0)` })
			.where(eq(uploadLinks.id, linkId));
	}
}

function sumSizes(rows: ReadonlyArray<{ readonly sizeBytes: number | null }>): number {
	return rows.reduce((total, row) => total + (row.sizeBytes ?? 0), 0);
}

/**
 * The name the new file takes when the folder already has an item with it: the same one (the
 * insert then fails as a name conflict), "name (2)" and so on, or the same one as the upload of a
 * new version of the file that holds it. Only a checked file gets a new version: never a folder,
 * nor an upload still on its way.
 */
async function settleName(executor: Executor, upload: NewUpload): Promise<NameSettlement> {
	const holder = await findNameHolder(executor, upload, upload.name);

	if (holder === null) {
		return { name: upload.name, replacesId: null };
	}

	switch (upload.onConflict) {
		case NAME_CONFLICT_CHOICE.fail:
			return { name: upload.name, replacesId: null };
		case NAME_CONFLICT_CHOICE.replace:
			return { name: upload.name, replacesId: replaceableIdOf(holder) };
		case NAME_CONFLICT_CHOICE.keepBoth:
			return { name: await firstFreeFileName(executor, upload, upload.name), replacesId: null };
		default:
			return assertUnreachable(upload.onConflict);
	}
}

function replaceableIdOf(holder: NameHolderRow): NodeId {
	const isCheckedFile = holder.kind === NODE_KIND.file && holder.status === STATUS.ready;

	if (!isCheckedFile) {
		throw new NameConflictError('Only a file can be replaced by an upload');
	}

	return holder.id;
}

async function freeNameFor(executor: Executor, place: NamePlace, name: string): Promise<string> {
	const holder = await findNameHolder(executor, place, name);

	return holder === null ? name : firstFreeFileName(executor, place, name);
}

function firstFreeFileName(executor: Executor, place: NamePlace, name: string): Promise<string> {
	const isTaken = async (candidate: string): Promise<boolean> => (await findNameHolder(executor, place, candidate)) !== null;

	return firstFreeName({ name, kind: 'file', isTaken });
}

function toPendingUpload(row: PendingRow): PendingUpload {
	const { parentId, sizeBytes, storageKey, uploadExpiresAt } = row;
	const isCompleteUpload = parentId !== null && sizeBytes !== null && storageKey !== null && uploadExpiresAt !== null;

	if (!isCompleteUpload) {
		throw new Error(`Upload ${row.id} lacks its folder, size, storage key or expiry`);
	}

	return {
		status: 'pending',
		id: toNodeId(row.id),
		parentId: toNodeId(parentId),
		name: row.name,
		sizeBytes,
		storageKey: storageKeySchema.parse(storageKey),
		expiresAt: uploadExpiresAt,
	};
}

function isPastGrace(staleAfterSeconds: number): SQL | undefined {
	return lt(nodes.uploadExpiresAt, sql`now() - make_interval(secs => ${staleAfterSeconds})`);
}
