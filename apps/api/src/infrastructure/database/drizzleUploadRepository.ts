import { and, eq, isNull, lt, sql } from 'drizzle-orm';

import type { NodeId, UserId } from '@archeion/shared';

import type { MarkReadyInput, NewUpload, PendingUpload, UploadRecord, UploadRepository } from '../../application/files/uploadRepository';
import { NameConflictError } from '../../domain/errors';
import { storageKeySchema } from '../../domain/files/storageKey';
import type { StoredFile } from '../../domain/nodes/node';
import { suffixedName } from '../../domain/nodes/suffixedName';
import { assertUnreachable } from '../../lib/assertUnreachable';
import { releaseUploads, reserveUpload, type Executor } from './accountUsage';
import type { Database } from './database';
import { assertOwnFolder, nodeColumns, translateNameConflict } from './drizzleNodeRepository';
import { trashSubtree } from './drizzleTrashRepository';
import { toNodeId, toStoredFile } from './rowMapping';
import { nodes, users } from './schema';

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
	readonly name: string;
	readonly sizeBytes: number | null;
	readonly storageKey: string | null;
	readonly uploadExpiresAt: Date | null;
};

const pendingColumns = {
	id: nodes.id,
	name: nodes.name,
	sizeBytes: nodes.sizeBytes,
	storageKey: nodes.storageKey,
	uploadExpiresAt: nodes.uploadExpiresAt,
};

export function createUploadRepository(database: Database): UploadRepository {
	return { createPending, findOwned, markReady, discard };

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
		};

		try {
			return await database.transaction(async (transaction) => {
				await releaseStaleUploads(transaction, upload.ownerId, upload.staleAfterSeconds);
				await reserveUpload(transaction, reservation);
				await assertOwnFolder(transaction, upload.ownerId, upload.parentId);

				// After reserveUpload: the owner's row is locked, so no other request takes the name meanwhile.
				const name = await settleName(transaction, upload);
				const [row] = await transaction
					.insert(nodes)
					.values({ ...values, name })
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
		const isOwnFile = and(eq(nodes.id, uploadId), eq(nodes.ownerId, ownerId), eq(nodes.kind, 'file'), isNull(nodes.deletedAt));
		const [row] = await database
			.select({ ...nodeColumns, ...pendingColumns, status: nodes.status })
			.from(nodes)
			.where(isOwnFile);

		if (row === undefined) {
			return null;
		}

		return row.status === 'ready' ? { status: 'ready', file: toStoredFile(row) } : toPendingUpload(row);
	}

	function markReady(input: MarkReadyInput): Promise<StoredFile | null> {
		return database.transaction(async (transaction) => {
			const isOwnPending = and(eq(nodes.id, input.uploadId), eq(nodes.ownerId, input.ownerId), eq(nodes.status, 'pending'), isNull(nodes.deletedAt));
			const readyValues = { status: 'ready' as const, contentType: input.contentType, uploadExpiresAt: null, updatedAt: sql`now()` };
			const [row] = await transaction.update(nodes).set(readyValues).where(isOwnPending).returning(nodeColumns);

			if (row === undefined) {
				return null;
			}

			const file = toStoredFile(row);
			const counters = { usedBytes: sql`${users.usedBytes} + ${file.sizeBytes}`, reservedBytes: sql`${users.reservedBytes} - ${file.sizeBytes}` };

			await transaction.update(users).set(counters).where(eq(users.id, input.ownerId));

			return file;
		});
	}

	async function discard(ownerId: UserId, uploadId: NodeId): Promise<void> {
		await database.transaction(async (transaction) => {
			const isOwnPending = and(eq(nodes.id, uploadId), eq(nodes.ownerId, ownerId), eq(nodes.status, 'pending'));
			const removed = await transaction.delete(nodes).where(isOwnPending).returning({ sizeBytes: nodes.sizeBytes });

			await releaseUploads(transaction, { ownerId, items: removed.length, reservedBytes: sumSizes(removed) });
		});
	}
}

// Frees what abandoned uploads hold. Their objects, if any, are left to the lifecycle rule that
// deletes pending/ after a day.
async function releaseStaleUploads(executor: Executor, ownerId: UserId, staleAfterSeconds: number): Promise<void> {
	const isStale = and(
		eq(nodes.ownerId, ownerId),
		eq(nodes.status, 'pending'),
		lt(nodes.uploadExpiresAt, sql`now() - make_interval(secs => ${staleAfterSeconds})`),
	);
	const removed = await executor.delete(nodes).where(isStale).returning({ sizeBytes: nodes.sizeBytes });

	await releaseUploads(executor, { ownerId, items: removed.length, reservedBytes: sumSizes(removed) });
}

function sumSizes(rows: ReadonlyArray<{ readonly sizeBytes: number | null }>): number {
	return rows.reduce((total, row) => total + (row.sizeBytes ?? 0), 0);
}

/**
 * The name the new file takes when the folder already has an item with it: the same one (the
 * insert then fails as a name conflict), "name (2)" and so on, or the same one after the file
 * that held it went to the trash. Only a checked file is replaced: never a folder, nor an upload
 * still on its way.
 */
async function settleName(executor: Executor, upload: NewUpload): Promise<string> {
	const holder = await findHolder(executor, upload, upload.name);

	if (holder === null) {
		return upload.name;
	}

	switch (upload.onConflict) {
		case 'fail':
			return upload.name;
		case 'replace':
			return replaceHolder(executor, upload, holder);
		case 'keepBoth':
			return firstFreeName(executor, upload);
		default:
			return assertUnreachable(upload.onConflict);
	}
}

async function replaceHolder(executor: Executor, upload: NewUpload, holder: NameHolderRow): Promise<string> {
	const isCheckedFile = holder.kind === 'file' && holder.status === 'ready';

	if (!isCheckedFile) {
		throw new NameConflictError('Only a file can be replaced by an upload');
	}

	await trashSubtree(executor, upload.ownerId, toNodeId(holder.id));

	return upload.name;
}

async function firstFreeName(executor: Executor, upload: NewUpload): Promise<string> {
	for (let attempt = FIRST_SUFFIX; attempt < FIRST_SUFFIX + MAX_SUFFIX_ATTEMPTS; attempt += 1) {
		const candidate = suffixedName(upload.name, 'file', attempt);

		if ((await findHolder(executor, upload, candidate)) === null) {
			return candidate;
		}
	}

	throw new NameConflictError(`No free name for ${upload.name} after ${MAX_SUFFIX_ATTEMPTS} attempts`);
}

// The unique index decides what holds a name: anything outside the trash, pending uploads included.
async function findHolder(executor: Executor, upload: NewUpload, name: string): Promise<NameHolderRow | null> {
	const holdsName = and(
		eq(nodes.ownerId, upload.ownerId),
		eq(nodes.parentId, upload.parentId),
		isNull(nodes.deletedAt),
		sql`${nodes.nameKey} = lower(${name})`,
	);
	const [row] = await executor.select({ id: nodes.id, kind: nodes.kind, status: nodes.status }).from(nodes).where(holdsName);

	return row ?? null;
}

function toPendingUpload(row: PendingRow): PendingUpload {
	const { sizeBytes, storageKey, uploadExpiresAt } = row;
	const isCompleteUpload = sizeBytes !== null && storageKey !== null && uploadExpiresAt !== null;

	if (!isCompleteUpload) {
		throw new Error(`Upload ${row.id} lacks its size, storage key or expiry`);
	}

	return {
		status: 'pending',
		id: toNodeId(row.id),
		name: row.name,
		sizeBytes,
		storageKey: storageKeySchema.parse(storageKey),
		expiresAt: uploadExpiresAt,
	};
}
