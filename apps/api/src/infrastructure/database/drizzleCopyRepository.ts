import { and, asc, eq, inArray, isNull, lt, notExists, or, sql } from 'drizzle-orm';

import { COPY_JOB_STATUS, copyJobIdSchema, NODE_KIND, type CopyJob, type CopyJobId, type NodeId, type UserId } from '@archeion/shared';

import type {
	ClaimedCopyItem,
	CopyItemFinish,
	CopyItemOutcome,
	CopyRepository,
	FolderCopy,
	NewFileCopy,
	NewFolderCopy,
	PendingCopy,
} from '../../application/copies/copyRepository';
import { STATUS, WORK_QUEUE } from '../../constants/archeion';
import { CopyTooLargeError, NotFoundError, RootFolderImmutableError } from '../../domain/errors';
import { firstFreeName } from '../../domain/nodes/firstFreeName';
import type { Folder } from '../../domain/nodes/node';
import { storageKeySchema, type StorageKey } from '../../domain/nodes/storageKey';
import { isOutsideTrash, ownedBy, ownedIn, visibleIn } from './access';
import { lockOwner, reserveItems, reserveUpload } from './accountUsage';
import type { Database, Executor } from './database';
import { findNameHolder, type NamePlace } from './nameHolders';
import { nodeColumns, translateNameConflict } from './nodeRows';
import { wakeWorker } from './notifications';
import { toFolder, toNodeId, toUserId } from './rowMapping';
import { copyJobItems, copyJobs, nodes } from './schema';

// A node of the folder being copied, its own row first and then the levels under it.
type TreeRow = {
	readonly id: string;
	readonly parentId: string | null;
	readonly kind: 'folder' | 'file';
	readonly name: string;
	readonly color: string | null;
	readonly sizeBytes: number | null;
	readonly contentType: string | null;
	readonly storageKey: string | null;
};

type CopiedTree = {
	readonly copy: NewFolderCopy;
	readonly rows: ReadonlyArray<TreeRow>;
	readonly root: Folder;
	readonly jobId: CopyJobId;
};

const jobColumns = {
	id: copyJobs.id,
	status: copyJobs.status,
	totalFiles: copyJobs.totalFiles,
	copiedFiles: copyJobs.copiedFiles,
	failedFiles: copyJobs.failedFiles,
};

type CopyableFile = {
	readonly parentId: NodeId;
	readonly name: string;
	readonly sizeBytes: number;
	readonly storageKey: StorageKey;
	readonly contentType: string;
};

type PendingFileCopy = {
	readonly copy: NewFolderCopy;
	readonly row: TreeRow;
	readonly parentId: NodeId;
	readonly jobId: CopyJobId;
};

export function createCopyRepository(database: Database): CopyRepository {
	return { createFileCopy, createFolderCopy, findJob, claimNextItem, finishItem };

	async function createFileCopy(copy: NewFileCopy): Promise<PendingCopy> {
		try {
			return await database.transaction(async (transaction) => {
				// The owner's row first, as every change to the drive takes it.
				await lockOwner(transaction, copy.ownerId);

				const source = await findCopyableFile(transaction, copy.ownerId, copy.fileId);

				await reserveUpload(transaction, {
					ownerId: copy.ownerId,
					itemLimit: copy.itemLimit,
					quotaBytes: copy.quotaBytes,
					sizeBytes: source.sizeBytes,
				});

				const place: NamePlace = { ownerId: copy.ownerId, parentId: source.parentId };
				const name = await freeName(transaction, place, source.name, NODE_KIND.file);
				const values = { ...pendingFileValues(copy, place.parentId, name, source.sizeBytes), storageKey: copy.storageKey };
				const [row] = await transaction.insert(nodes).values(values).returning({ id: nodes.id });

				if (row === undefined) {
					throw new Error('Inserting the copy returned no row');
				}

				return { id: toNodeId(row.id), sourceStorageKey: source.storageKey, storageKey: copy.storageKey, contentType: source.contentType };
			});
		} catch (error) {
			throw translateNameConflict(error);
		}
	}

	async function createFolderCopy(copy: NewFolderCopy): Promise<FolderCopy> {
		try {
			return await database.transaction(async (transaction) => {
				await lockOwner(transaction, copy.ownerId);

				const rows = await readTree(transaction, copy);
				const [source] = rows;

				if (source === undefined) {
					throw new NotFoundError('Folder not found');
				}

				if (source.parentId === null) {
					throw new RootFolderImmutableError('The root folder cannot be copied');
				}

				const files = rows.filter((row) => row.kind === NODE_KIND.file);
				const bytes = files.reduce((total, row) => total + (row.sizeBytes ?? 0), 0);
				const reservation = { ownerId: copy.ownerId, itemLimit: copy.itemLimit, quotaBytes: copy.quotaBytes, items: rows.length, sizeBytes: bytes };

				await reserveItems(transaction, reservation);

				const root = await insertRoot(transaction, copy, source);
				const jobId = await insertJob(transaction, copy.ownerId, files.length);

				await insertTree(transaction, { copy, rows, root, jobId });

				if (files.length > 0) {
					await wakeWorker(transaction, WORK_QUEUE.copies);
				}

				const job = await readJob(transaction, copy.ownerId, jobId);

				if (job === null) {
					throw new Error('The copy job just made is gone');
				}

				return { folder: root, job };
			});
		} catch (error) {
			throw translateNameConflict(error);
		}
	}

	function findJob(ownerId: UserId, jobId: CopyJobId): Promise<CopyJob | null> {
		return readJob(database, ownerId, jobId);
	}

	async function claimNextItem(reclaimAfterSeconds: number): Promise<ClaimedCopyItem | null> {
		const isClaimable = or(isNull(copyJobItems.claimedAt), lt(copyJobItems.claimedAt, sql`now() - make_interval(secs => ${reclaimAfterSeconds})`));
		// Oldest job first (its id is time-ordered); another worker's claim in progress is skipped. A file
		// in the trash waits there, pending, until it is restored or the trash takes it.
		const next = database
			.select({ nodeId: copyJobItems.nodeId })
			.from(copyJobItems)
			.innerJoin(nodes, eq(nodes.id, copyJobItems.nodeId))
			.where(and(isClaimable, isOutsideTrash))
			.orderBy(asc(copyJobItems.jobId), asc(copyJobItems.nodeId))
			.limit(1)
			.for('update', { of: copyJobItems, skipLocked: true });
		const [claimed] = await database
			.update(copyJobItems)
			.set({ claimedAt: sql`now()`, attempts: sql`${copyJobItems.attempts} + 1` })
			.where(inArray(copyJobItems.nodeId, next))
			.returning({
				nodeId: copyJobItems.nodeId,
				jobId: copyJobItems.jobId,
				sourceStorageKey: copyJobItems.sourceStorageKey,
				contentType: copyJobItems.contentType,
				attempts: copyJobItems.attempts,
			});

		if (claimed === undefined) {
			return null;
		}

		const [node] = await database
			.select({ ownerId: nodes.ownerId, parentId: nodes.parentId, storageKey: nodes.storageKey, status: nodes.status })
			.from(nodes)
			.where(eq(nodes.id, claimed.nodeId));

		if (node === undefined) {
			throw new Error(`Copy ${claimed.nodeId} lacks its row`);
		}

		const { parentId, storageKey } = node;
		const isComplete = parentId !== null && storageKey !== null;

		if (!isComplete) {
			throw new Error(`Copy ${claimed.nodeId} lacks its folder or its storage key`);
		}

		return {
			ownerId: toUserId(node.ownerId),
			jobId: copyJobIdSchema.parse(claimed.jobId),
			nodeId: toNodeId(claimed.nodeId),
			folderId: toNodeId(parentId),
			sourceStorageKey: storageKeySchema.parse(claimed.sourceStorageKey),
			storageKey: storageKeySchema.parse(storageKey),
			contentType: claimed.contentType,
			isReady: node.status === STATUS.ready,
			attempts: claimed.attempts,
		};
	}

	function finishItem(item: ClaimedCopyItem, outcome: CopyItemOutcome): Promise<CopyItemFinish> {
		return database.transaction(async (transaction) => {
			// The job's row first: two workers finishing its last two files at once take turns, so the
			// second one sees none left and closes it.
			await lockJob(transaction, item.jobId);

			const isReleased = await releaseItem(transaction, item);

			if (!isReleased) {
				return STATUS.stale;
			}

			await countOutcome(transaction, item.jobId, outcome);

			const isClosed = await closeJobIfEmpty(transaction, item.jobId);

			return isClosed ? STATUS.done : STATUS.counted;
		});
	}
}

async function lockJob(executor: Executor, jobId: CopyJobId): Promise<void> {
	await executor.select({ id: copyJobs.id }).from(copyJobs).where(eq(copyJobs.id, jobId)).for('update');
}

// Only the item's latest claim lets it go: a worker whose claim expired, and whose item another worker
// took since, lets go of nothing.
async function releaseItem(executor: Executor, item: ClaimedCopyItem): Promise<boolean> {
	const isLatestClaim = and(eq(copyJobItems.nodeId, item.nodeId), eq(copyJobItems.attempts, item.attempts));
	const released = await executor.delete(copyJobItems).where(isLatestClaim).returning({ nodeId: copyJobItems.nodeId });

	return released.length > 0;
}

async function countOutcome(executor: Executor, jobId: CopyJobId, outcome: CopyItemOutcome): Promise<void> {
	const counter = outcome === STATUS.copied ? { copiedFiles: sql`${copyJobs.copiedFiles} + 1` } : { failedFiles: sql`${copyJobs.failedFiles} + 1` };

	await executor.update(copyJobs).set(counter).where(eq(copyJobs.id, jobId));
}

async function closeJobIfEmpty(executor: Executor, jobId: CopyJobId): Promise<boolean> {
	const hasNoItemLeft = notExists(executor.select({ nodeId: copyJobItems.nodeId }).from(copyJobItems).where(eq(copyJobItems.jobId, jobId)));
	const closed = await executor
		.update(copyJobs)
		.set({ status: COPY_JOB_STATUS.done, finishedAt: sql`now()` })
		.where(and(eq(copyJobs.id, jobId), hasNoItemLeft))
		.returning({ id: copyJobs.id });

	return closed.length > 0;
}

// A ready file of the owner's, outside the trash: a pending upload has nothing to copy yet.
async function findCopyableFile(executor: Executor, ownerId: UserId, fileId: NodeId): Promise<CopyableFile> {
	const isCopyable = and(eq(nodes.id, fileId), ownedBy(ownerId), eq(nodes.kind, 'file'), eq(nodes.status, 'ready'), isOutsideTrash);
	const [row] = await executor
		.select({ parentId: nodes.parentId, name: nodes.name, sizeBytes: nodes.sizeBytes, storageKey: nodes.storageKey, contentType: nodes.contentType })
		.from(nodes)
		.where(isCopyable);

	if (row === undefined) {
		throw new NotFoundError('File not found');
	}

	const { parentId, sizeBytes, storageKey, contentType } = row;
	const isComplete = parentId !== null && sizeBytes !== null && storageKey !== null && contentType !== null;

	if (!isComplete) {
		throw new Error(`File ${fileId} lacks its folder, size, storage key or content type`);
	}

	return { parentId: toNodeId(parentId), name: row.name, sizeBytes, storageKey: storageKeySchema.parse(storageKey), contentType };
}

// The folder and what it shows under it, level by level: subfolders and ready files outside the
// trash. One row past the limit is enough to refuse.
async function readTree(executor: Executor, copy: NewFolderCopy): Promise<ReadonlyArray<TreeRow>> {
	const result = await executor.execute<TreeRow & { depth: number }>(sql`
		with recursive tree as (
			select n.id, n.parent_id, n.kind, n.name, n.color, n.size_bytes, n.content_type, n.storage_key, 0 as depth
			from nodes n
			where n.id = ${copy.folderId} and n.kind = 'folder' and ${ownedIn('n', copy.ownerId)} and ${visibleIn('n')}
			union all
			select c.id, c.parent_id, c.kind, c.name, c.color, c.size_bytes, c.content_type, c.storage_key, tree.depth + 1
			from nodes c join tree on c.parent_id = tree.id
			where tree.kind = 'folder' and ${ownedIn('c', copy.ownerId)} and ${visibleIn('c')}
		)
		select id, parent_id as "parentId", kind, name, color, size_bytes::float8 as "sizeBytes", content_type as "contentType",
			storage_key as "storageKey", depth
		from tree order by depth
		limit ${copy.maxItems + 2}
	`);
	const rows = result.rows;

	// The folder itself is not counted: the limit is on what it holds.
	if (rows.length - 1 > copy.maxItems) {
		throw new CopyTooLargeError(`The folder holds more than ${String(copy.maxItems)} items`);
	}

	return rows;
}

async function insertRoot(executor: Executor, copy: NewFolderCopy, source: TreeRow): Promise<Folder> {
	const parentId = toNodeId(source.parentId ?? '');
	const name = await freeName(executor, { ownerId: copy.ownerId, parentId }, source.name, NODE_KIND.folder);
	const [row] = await executor
		.insert(nodes)
		.values({ ownerId: copy.ownerId, parentId, kind: 'folder', name, color: source.color })
		.returning(nodeColumns);

	if (row === undefined) {
		throw new Error('Inserting the folder copy returned no row');
	}

	return toFolder(row);
}

async function insertJob(executor: Executor, ownerId: UserId, totalFiles: number): Promise<CopyJobId> {
	// With no file to copy, the job is done as it is made.
	const finished = totalFiles === 0 ? { status: COPY_JOB_STATUS.done, finishedAt: sql`now()` } : {};
	const [row] = await executor
		.insert(copyJobs)
		.values({ ownerId, totalFiles, ...finished })
		.returning({ id: copyJobs.id });

	if (row === undefined) {
		throw new Error('Inserting the copy job returned no row');
	}

	return copyJobIdSchema.parse(row.id);
}

// Level by level, so each row's parent is already copied: the subfolders as they are, the files
// pending under a key of their own, each with its job item. Names need no settling: the new folder
// starts empty and keeps the original's names, unique there already.
async function insertTree(executor: Executor, { copy, rows, root, jobId }: CopiedTree): Promise<void> {
	const copiedIds = new Map<string, NodeId>([[rows[0]?.id ?? '', root.id]]);

	for (const row of rows.slice(1)) {
		const parentId = copiedIds.get(row.parentId ?? '');

		if (parentId === undefined) {
			throw new Error(`The copy of ${row.id} has no parent copied before it`);
		}

		if (row.kind === NODE_KIND.folder) {
			const [folder] = await executor
				.insert(nodes)
				.values({ ownerId: copy.ownerId, parentId, kind: 'folder', name: row.name, color: row.color })
				.returning({ id: nodes.id });

			copiedIds.set(row.id, toNodeId(folder?.id ?? ''));

			continue;
		}

		await insertPendingFile(executor, { copy, row, parentId, jobId });
	}
}

async function insertPendingFile(executor: Executor, { copy, row, parentId, jobId }: PendingFileCopy): Promise<void> {
	const { sizeBytes, storageKey, contentType } = row;

	if (sizeBytes === null || storageKey === null || contentType === null) {
		throw new Error(`File ${row.id} lacks its size, storage key or content type`);
	}

	const values = { ...pendingFileValues(copy, parentId, row.name, sizeBytes), storageKey: copy.newStorageKey() };
	const [file] = await executor.insert(nodes).values(values).returning({ id: nodes.id });

	if (file === undefined) {
		throw new Error('Inserting a file copy returned no row');
	}

	await executor.insert(copyJobItems).values({ nodeId: file.id, jobId, sourceStorageKey: storageKey, contentType });
}

function pendingFileValues(copy: { readonly ownerId: UserId; readonly expiresInSeconds: number }, parentId: NodeId, name: string, sizeBytes: number) {
	return {
		ownerId: copy.ownerId,
		parentId,
		kind: 'file' as const,
		name,
		sizeBytes,
		status: 'pending' as const,
		uploadExpiresAt: sql`now() + make_interval(secs => ${copy.expiresInSeconds})`,
	};
}

function freeName(executor: Executor, place: NamePlace, name: string, kind: 'folder' | 'file'): Promise<string> {
	const isTaken = async (candidate: string): Promise<boolean> => (await findNameHolder(executor, place, candidate)) !== null;

	return firstFreeName({ name, kind, isTaken });
}

// A job with no file left to copy is done, however its files went: emptying the trash takes waiting
// files with their rows, and then no worker finishes them.
async function readJob(executor: Executor, ownerId: UserId, jobId: CopyJobId): Promise<CopyJob | null> {
	const hasFilesLeft = sql<boolean>`exists (select 1 from ${copyJobItems} where ${copyJobItems.jobId} = ${copyJobs.id})`;
	const [row] = await executor
		.select({ ...jobColumns, hasFilesLeft })
		.from(copyJobs)
		.where(and(eq(copyJobs.id, jobId), ownedBy(ownerId, copyJobs.ownerId)));

	if (row === undefined) {
		return null;
	}

	const { hasFilesLeft: isWaiting, ...job } = row;
	const status = isWaiting ? job.status : COPY_JOB_STATUS.done;

	return { ...job, status, id: copyJobIdSchema.parse(job.id) };
}
