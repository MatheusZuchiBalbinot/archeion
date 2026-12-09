import { and, asc, eq, inArray, isNull, lt, notExists, or, sql } from 'drizzle-orm';

import { COPY_JOB_STATUS, copyJobIdSchema, type CopyJobId } from '@archeion/shared';

import type {
	ClaimedCopyItem,
	CopyItemFinish,
	CopyItemOutcome,
	CopyItemQueue,
} from '../../application/copies/copyPorts';
import { STATUS } from '../../constants/archeion';
import { storageKeySchema } from '../../domain/nodes/storageKey';
import { notTrashed } from './access';
import type { Executor } from './database';
import { toNodeId, toUserId } from './rowMapping';
import { copyJobItems, copyJobs, nodes } from './schema';

type ClaimedRow = {
	readonly nodeId: string;
	readonly jobId: string;
	readonly sourceStorageKey: string;
	readonly contentType: string;
	readonly attempts: number;
	readonly ownerId: string;
	readonly parentId: string | null;
	readonly storageKey: string | null;
	readonly status: 'pending' | 'ready' | null;
};

const claimedColumns = {
	nodeId: copyJobItems.nodeId,
	jobId: copyJobItems.jobId,
	sourceStorageKey: copyJobItems.sourceStorageKey,
	contentType: copyJobItems.contentType,
	attempts: copyJobItems.attempts,
	ownerId: nodes.ownerId,
	parentId: nodes.parentId,
	storageKey: nodes.storageKey,
	status: nodes.status,
};

export function createCopyItemQueue(executor: Executor): CopyItemQueue {
	return { claimNext, finish };

	async function claimNext(reclaimAfterSeconds: number): Promise<ClaimedCopyItem | null> {
		const isClaimable = or(
			isNull(copyJobItems.claimedAt),
			lt(copyJobItems.claimedAt, sql`now() - make_interval(secs => ${reclaimAfterSeconds})`),
		);
		// Oldest job first (its id is time-ordered); another worker's claim in progress is skipped. A file
		// in the trash waits there, pending, until it is restored or the trash takes it.
		const next = executor
			.select({ nodeId: copyJobItems.nodeId })
			.from(copyJobItems)
			.innerJoin(nodes, eq(nodes.id, copyJobItems.nodeId))
			.where(and(isClaimable, notTrashed()))
			.orderBy(asc(copyJobItems.jobId), asc(copyJobItems.nodeId))
			.limit(1)
			.for('update', { of: copyJobItems, skipLocked: true });
		const isNextItem = and(inArray(copyJobItems.nodeId, next), eq(nodes.id, copyJobItems.nodeId));
		const [claimed] = await executor
			.update(copyJobItems)
			.set({ claimedAt: sql`now()`, attempts: sql`${copyJobItems.attempts} + 1` })
			.from(nodes)
			.where(isNextItem)
			.returning(claimedColumns);

		return claimed === undefined ? null : toClaimedItem(claimed);
	}

	// The job's row first: two workers finishing its last two files at once take turns, so the second
	// one sees none left and closes it.
	async function finish(item: ClaimedCopyItem, outcome: CopyItemOutcome): Promise<CopyItemFinish> {
		await lockJob(executor, item.jobId);

		const isReleased = await releaseItem(executor, item);

		if (!isReleased) {
			return STATUS.stale;
		}

		await countOutcome(executor, item.jobId, outcome);

		const isClosed = await closeJobIfEmpty(executor, item.jobId);

		return isClosed ? STATUS.done : STATUS.counted;
	}
}

function toClaimedItem(row: ClaimedRow): ClaimedCopyItem {
	const { parentId, storageKey } = row;
	const isComplete = parentId !== null && storageKey !== null;

	if (!isComplete) {
		throw new Error(`Copy ${row.nodeId} lacks its folder or its storage key`);
	}

	return {
		ownerId: toUserId(row.ownerId),
		jobId: copyJobIdSchema.parse(row.jobId),
		nodeId: toNodeId(row.nodeId),
		folderId: toNodeId(parentId),
		sourceStorageKey: storageKeySchema.parse(row.sourceStorageKey),
		storageKey: storageKeySchema.parse(storageKey),
		contentType: row.contentType,
		isReady: row.status === STATUS.ready,
		attempts: row.attempts,
	};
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
	const counter =
		outcome === STATUS.copied
			? { copiedFiles: sql`${copyJobs.copiedFiles} + 1` }
			: { failedFiles: sql`${copyJobs.failedFiles} + 1` };

	await executor.update(copyJobs).set(counter).where(eq(copyJobs.id, jobId));
}

async function closeJobIfEmpty(executor: Executor, jobId: CopyJobId): Promise<boolean> {
	const hasNoItemLeft = notExists(
		executor.select({ nodeId: copyJobItems.nodeId }).from(copyJobItems).where(eq(copyJobItems.jobId, jobId)),
	);
	const closed = await executor
		.update(copyJobs)
		.set({ status: COPY_JOB_STATUS.done, finishedAt: sql`now()` })
		.where(and(eq(copyJobs.id, jobId), hasNoItemLeft))
		.returning({ id: copyJobs.id });

	return closed.length > 0;
}
