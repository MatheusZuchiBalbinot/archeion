import { and, eq, isNull, lt, sql } from 'drizzle-orm';

import type { NodeId, UserId } from '@archeion/shared';

import type {
	MarkReadyInput,
	NewUpload,
	PendingUpload,
	PublishedUpload,
	UploadRecord,
	UploadRepository,
} from '../../application/files/uploadRepository';
import { NameConflictError } from '../../domain/errors';
import type { StoredFile } from '../../domain/nodes/node';
import { storageKeySchema } from '../../domain/nodes/storageKey';
import { suffixedName } from '../../domain/nodes/suffixedName';
import { assertUnreachable } from '../../lib/assertUnreachable';
import { ownedBy, reachableBy } from './access';
import { releaseUploads, reserveUpload, type Executor } from './accountUsage';
import type { Database } from './database';
import { assertOwnFolder, findOwnedFile, nodeColumns, translateNameConflict } from './drizzleNodeRepository';
import { dropVersionsBeyond } from './fileVersionRows';
import { toNodeId, toStoredFile } from './rowMapping';
import { fileVersions, nodes, uploadLinks, users } from './schema';

// Where a name is looked for: a folder of one owner.
type Place = {
	readonly ownerId: UserId;
	readonly parentId: NodeId;
};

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
};

type Replacement = {
	readonly input: MarkReadyInput;
	readonly pending: LockedPending;
	readonly file: StoredFile;
};

type NameHolderRow = {
	readonly id: string;
	readonly kind: 'folder' | 'file';
	readonly status: 'pending' | 'ready' | null;
};

// "name (2)" is the first copy, as when restoring from the trash.
const FIRST_SUFFIX = 2;
const MAX_SUFFIX_ATTEMPTS = 1000;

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
	return { createPending, findOwned, markReady, discard, releaseStale };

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
				await releaseStaleUploads(transaction, upload.ownerId, upload.staleAfterSeconds);
				await reserveUpload(transaction, reservation);
				await assertOwnFolder(transaction, upload.ownerId, upload.parentId);

				// After reserveUpload: the owner's row is locked, so no other request takes the name meanwhile.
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
		const isOwnFile = and(eq(nodes.id, uploadId), reachableBy(ownerId), eq(nodes.kind, 'file'), isNull(nodes.deletedAt));
		const [row] = await database
			.select({ ...nodeColumns, ...pendingColumns, status: nodes.status })
			.from(nodes)
			.where(isOwnFile);

		if (row === undefined) {
			return findReplacedFile(ownerId, uploadId);
		}

		return row.status === 'ready' ? { status: 'ready', file: toStoredFile(row) } : toPendingUpload(row);
	}

	// An upload that became the new content of a file is gone; the version it pushed aside remembers it.
	async function findReplacedFile(ownerId: UserId, uploadId: NodeId): Promise<UploadRecord | null> {
		const isReplacedBy = and(eq(fileVersions.ownerId, ownerId), eq(fileVersions.replacedByUploadId, uploadId));
		const [version] = await database.select({ fileId: fileVersions.fileId }).from(fileVersions).where(isReplacedBy);
		const file = version === undefined ? null : await findOwnedFile(database, ownerId, toNodeId(version.fileId));

		return file === null ? null : { status: 'ready', file };
	}

	function markReady(input: MarkReadyInput): Promise<PublishedUpload | null> {
		return database.transaction(async (transaction) => {
			const pending = await lockPending(transaction, input);

			if (pending === null) {
				return null;
			}

			if (pending.replacesId === null) {
				return { kind: 'created', file: await publishAsFile(transaction, input, pending.name) };
			}

			// The owner's row: a restore or another version of the same file waits, and a free name
			// found below stays free until the commit.
			await transaction.select({ id: users.id }).from(users).where(eq(users.id, input.ownerId)).for('update');

			const file = await findReplaceable(transaction, input, pending.replacesId);

			if (file === null) {
				const name = await freeNameFor(transaction, { ownerId: input.ownerId, parentId: pending.parentId }, pending.name);

				return { kind: 'created', file: await publishAsFile(transaction, input, name) };
			}

			return { kind: 'updated', file: await replaceContent(transaction, { input, pending, file }) };
		});
	}

	async function releaseStale(ownerId: UserId, staleAfterSeconds: number): Promise<void> {
		await database.transaction((transaction) => releaseStaleUploads(transaction, ownerId, staleAfterSeconds));
	}

	async function discard(ownerId: UserId, uploadId: NodeId): Promise<void> {
		await database.transaction(async (transaction) => {
			const isOwnPending = and(eq(nodes.id, uploadId), ownedBy(ownerId), eq(nodes.status, 'pending'));
			const removed = await transaction.delete(nodes).where(isOwnPending).returning(releasedColumns);

			await releaseUploads(transaction, { ownerId, items: removed.length, reservedBytes: sumSizes(removed) });
			await giveLinkSlotsBack(transaction, removed);
		});
	}
}

// Locked, so a second completion of the same upload waits and then finds it no longer pending.
async function lockPending(executor: Executor, input: MarkReadyInput): Promise<LockedPending | null> {
	const isOwnPending = and(eq(nodes.id, input.uploadId), ownedBy(input.ownerId), eq(nodes.status, 'pending'), isNull(nodes.deletedAt));
	const [row] = await executor
		.select({ ...pendingColumns, replacesId: nodes.replacesId })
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

	return { id: toNodeId(row.id), parentId: toNodeId(parentId), name: row.name, sizeBytes, storageKey, replacesId };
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

// Frees what abandoned uploads hold. Their objects, if any, are left to the lifecycle rule that
// deletes pending/ after a day.
async function releaseStaleUploads(executor: Executor, ownerId: UserId, staleAfterSeconds: number): Promise<void> {
	const isStale = and(
		ownedBy(ownerId),
		eq(nodes.status, 'pending'),
		lt(nodes.uploadExpiresAt, sql`now() - make_interval(secs => ${staleAfterSeconds})`),
	);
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
	const holder = await findHolder(executor, upload, upload.name);

	if (holder === null) {
		return { name: upload.name, replacesId: null };
	}

	switch (upload.onConflict) {
		case 'fail':
			return { name: upload.name, replacesId: null };
		case 'replace':
			return { name: upload.name, replacesId: replaceableIdOf(holder) };
		case 'keepBoth':
			return { name: await firstFreeName(executor, upload, upload.name), replacesId: null };
		default:
			return assertUnreachable(upload.onConflict);
	}
}

function replaceableIdOf(holder: NameHolderRow): NodeId {
	const isCheckedFile = holder.kind === 'file' && holder.status === 'ready';

	if (!isCheckedFile) {
		throw new NameConflictError('Only a file can be replaced by an upload');
	}

	return toNodeId(holder.id);
}

async function freeNameFor(executor: Executor, place: Place, name: string): Promise<string> {
	const holder = await findHolder(executor, place, name);

	return holder === null ? name : firstFreeName(executor, place, name);
}

async function firstFreeName(executor: Executor, place: Place, name: string): Promise<string> {
	for (let attempt = FIRST_SUFFIX; attempt < FIRST_SUFFIX + MAX_SUFFIX_ATTEMPTS; attempt += 1) {
		const candidate = suffixedName(name, 'file', attempt);

		if ((await findHolder(executor, place, candidate)) === null) {
			return candidate;
		}
	}

	throw new NameConflictError(`No free name for ${name} after ${MAX_SUFFIX_ATTEMPTS} attempts`);
}

// The unique index decides what holds a name: anything outside the trash, pending uploads included,
// except the uploads of a new version.
async function findHolder(executor: Executor, place: Place, name: string): Promise<NameHolderRow | null> {
	const holdsName = and(
		ownedBy(place.ownerId),
		eq(nodes.parentId, place.parentId),
		isNull(nodes.deletedAt),
		isNull(nodes.replacesId),
		sql`${nodes.nameKey} = lower(${name})`,
	);
	const [row] = await executor.select({ id: nodes.id, kind: nodes.kind, status: nodes.status }).from(nodes).where(holdsName);

	return row ?? null;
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
