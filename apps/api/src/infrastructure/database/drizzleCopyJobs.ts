import { and, eq, notExists, sql } from 'drizzle-orm';

import { COPY_JOB_STATUS, copyJobIdSchema, type CopyJob, type CopyJobId, type UserId } from '@archeion/shared';

import type { CopyJobs } from '../../application/copies/copyPorts';
import { WORK_QUEUE } from '../../constants/archeion';
import type { PlannedFile } from '../../domain/copies/folderCopyPlan';
import { chunksOf } from '../../lib/chunksOf';
import { ownedBy } from './access';
import type { Executor } from './database';
import { wakeWorker } from './notifications';
import { firstRow } from './rowMapping';
import { copyJobItems, copyJobs } from './schema';

type CopyJobRow = Omit<CopyJob, 'id'> & { readonly id: string };

type ItemValues = typeof copyJobItems.$inferInsert;

// Rows per insert: an item takes four parameters, and a command holds at most 65,535.
const ITEMS_PER_INSERT = 1000;

const jobColumns = {
	id: copyJobs.id,
	status: copyJobs.status,
	totalFiles: copyJobs.totalFiles,
	copiedFiles: copyJobs.copiedFiles,
	failedFiles: copyJobs.failedFiles,
};

export function createCopyJobs(executor: Executor): CopyJobs {
	return { create, addItems, find };

	async function create(ownerId: UserId, totalFiles: number): Promise<CopyJob> {
		// With no file to copy, the job is done as it is made.
		const finished = totalFiles === 0 ? { status: COPY_JOB_STATUS.done, finishedAt: sql`now()` } : {};
		const rows = await executor
			.insert(copyJobs)
			.values({ ownerId, totalFiles, ...finished })
			.returning(jobColumns);

		return toCopyJob(firstRow(rows, 'Inserting the copy job'));
	}

	async function addItems(jobId: CopyJobId, files: ReadonlyArray<PlannedFile>): Promise<void> {
		if (files.length === 0) {
			return;
		}

		const items = files.map((file) => itemValuesOf(jobId, file));

		for (const chunk of chunksOf(items, ITEMS_PER_INSERT)) {
			await executor.insert(copyJobItems).values([...chunk]);
		}

		await wakeWorker(executor, WORK_QUEUE.copies);
	}

	// A job with no file left to copy is done, however its files went: emptying the trash takes waiting
	// files with their rows, and then no worker finishes them.
	async function find(ownerId: UserId, jobId: CopyJobId): Promise<CopyJob | null> {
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

		return toCopyJob({ ...job, status });
	}
}

/**
 * Closes the owner's copies with no file left to copy. The worker closes the ones it finishes; a
 * waiting file deleted another way (the trash emptied, an upload released as abandoned or discarded)
 * takes its item with its row, and then only this closes its copy. Under the owner's lock, as the
 * worker's finish is, so the two take turns.
 */
export async function closeEmptiedCopyJobs(executor: Executor, ownerId: UserId): Promise<void> {
	const itemsOfJob = executor.select({ nodeId: copyJobItems.nodeId }).from(copyJobItems).where(eq(copyJobItems.jobId, copyJobs.id));
	const isEmptiedCopy = and(ownedBy(ownerId, copyJobs.ownerId), eq(copyJobs.status, COPY_JOB_STATUS.copying), notExists(itemsOfJob));

	await executor
		.update(copyJobs)
		.set({ status: COPY_JOB_STATUS.done, finishedAt: sql`now()` })
		.where(isEmptiedCopy);
}

function itemValuesOf(jobId: CopyJobId, { id, sourceStorageKey, contentType }: PlannedFile): ItemValues {
	return { nodeId: id, jobId, sourceStorageKey, contentType };
}

function toCopyJob(row: CopyJobRow): CopyJob {
	return { ...row, id: copyJobIdSchema.parse(row.id) };
}
