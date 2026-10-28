import { and, eq, isNull, lt, sql } from 'drizzle-orm';

import type { NodeId, UserId } from '@archeion/shared';

import type { MarkReadyInput, NewUpload, PendingUpload, UploadRecord, UploadRepository } from '../../application/files/uploadRepository';
import { storageKeySchema } from '../../domain/files/storageKey';
import type { StoredFile } from '../../domain/nodes/node';
import { releaseUploads, reserveUpload, type Executor } from './accountUsage';
import type { Database } from './database';
import { assertOwnFolder, nodeColumns, translateNameConflict } from './drizzleNodeRepository';
import { toNodeId, toStoredFile } from './rowMapping';
import { nodes, users } from './schema';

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

				const [row] = await transaction.insert(nodes).values(values).returning(pendingColumns);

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
