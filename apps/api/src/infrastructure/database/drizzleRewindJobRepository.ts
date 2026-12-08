import { and, asc, eq, lt, lte, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';

import { nodeIdSchema, rewindJobIdSchema, rewindResultSchema, type RewindJob, type RewindJobId, type UserId } from '@archeion/shared';

import type { RewindResult } from '../../application/rewind/rewindFolder';
import type { ClaimedRewindJob, NewRewindJob, RewindJobCreation, RewindJobRepository } from '../../application/rewind/rewindJobRepository';
import { STATUS, WORK_QUEUE } from '../../constants/archeion';
import { ownedBy } from './access';
import type { Database } from './database';
import { wakeWorker } from './notifications';
import { isUniqueViolation } from './postgresErrors';
import { toNodeId, toUserId } from './rowMapping';
import { rewindJobs } from './schema';

const itemIdsSchema = z.array(nodeIdSchema);
// The database's guard: one rewind waiting or running per owner.
const ONE_ACTIVE_PER_OWNER = 'rewind_jobs_one_active_per_owner';

export function createRewindJobRepository(database: Database): RewindJobRepository {
	return { create, find, claimNext, finish, fail, retryLater };

	async function create(job: NewRewindJob): Promise<RewindJobCreation> {
		const values = { ownerId: job.ownerId, folderId: job.folderId, rewindTo: job.at, itemIds: [...job.itemIds], requestId: job.requestId };

		try {
			const [row] = await database.insert(rewindJobs).values(values).returning({ id: rewindJobs.id });

			if (row === undefined) {
				throw new Error('Inserting the rewind job returned no row');
			}

			await wakeWorker(database, WORK_QUEUE.rewinds);

			return { status: 'created', jobId: rewindJobIdSchema.parse(row.id) };
		} catch (error) {
			if (isUniqueViolation(error, ONE_ACTIVE_PER_OWNER)) {
				return { status: 'alreadyActive' };
			}

			throw error;
		}
	}

	async function find(ownerId: UserId, jobId: RewindJobId): Promise<RewindJob | null> {
		const [row] = await database
			.select({ status: rewindJobs.status, result: rewindJobs.result })
			.from(rewindJobs)
			.where(and(eq(rewindJobs.id, jobId), ownedBy(ownerId, rewindJobs.ownerId)));

		if (row === undefined) {
			return null;
		}

		return row.status === STATUS.done ? { status: 'done', result: rewindResultSchema.parse(row.result) } : { status: row.status };
	}

	// One statement takes it: a second worker skips the row the first has locked.
	async function claimNext(reclaimAfterSeconds: number): Promise<ClaimedRewindJob | null> {
		const isAbandoned = and(eq(rewindJobs.status, 'running'), lt(rewindJobs.claimedAt, sql`now() - make_interval(secs => ${reclaimAfterSeconds})`));
		const isWaiting = and(eq(rewindJobs.status, 'pending'), lte(rewindJobs.availableAt, sql`now()`));
		const oldestClaimable = database
			.select({ id: rewindJobs.id })
			.from(rewindJobs)
			.where(or(isWaiting, isAbandoned))
			.orderBy(asc(rewindJobs.createdAt))
			.limit(1)
			.for('update', { skipLocked: true });
		const [row] = await database
			.update(rewindJobs)
			.set({ status: 'running', claimedAt: sql`now()`, attempts: sql`${rewindJobs.attempts} + 1` })
			.where(eq(rewindJobs.id, sql`(${oldestClaimable})`))
			.returning();

		if (row === undefined) {
			return null;
		}

		return {
			id: rewindJobIdSchema.parse(row.id),
			ownerId: toUserId(row.ownerId),
			folderId: toNodeId(row.folderId),
			at: row.rewindTo,
			itemIds: itemIdsSchema.parse(row.itemIds),
			requestId: row.requestId,
			attempts: row.attempts,
		};
	}

	async function finish(jobId: RewindJobId, result: RewindResult): Promise<void> {
		await database
			.update(rewindJobs)
			.set({ status: 'done', result, finishedAt: sql`now()` })
			.where(isRunning(jobId));
	}

	async function fail(jobId: RewindJobId): Promise<void> {
		await database
			.update(rewindJobs)
			.set({ status: 'failed', finishedAt: sql`now()` })
			.where(isRunning(jobId));
	}

	async function retryLater(jobId: RewindJobId, delaySeconds: number, error: string): Promise<void> {
		const waiting = {
			status: 'pending' as const,
			claimedAt: null,
			availableAt: sql`now() + make_interval(secs => ${delaySeconds})`,
			lastError: error,
		};

		await database.update(rewindJobs).set(waiting).where(isRunning(jobId));
	}

	// A job taken again by another round may have ended there first: it is never sent back.
	function isRunning(jobId: RewindJobId): SQL | undefined {
		return and(eq(rewindJobs.id, jobId), eq(rewindJobs.status, 'running'));
	}
}
