import { and, asc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import { nodeIdSchema, rewindJobIdSchema, rewindResultSchema, type RewindJob, type RewindJobId, type UserId } from '@archeion/shared';

import type { RewindResult } from '../../application/rewind/rewindFolder';
import type { ClaimedRewindJob, NewRewindJob, RewindJobRepository } from '../../application/rewind/rewindJobRepository';
import { STATUS } from '../../constants/archeion';
import { ownedBy } from './access';
import type { Database } from './database';
import { toNodeId, toUserId } from './rowMapping';
import { rewindJobs } from './schema';

const itemIdsSchema = z.array(nodeIdSchema);

export function createRewindJobRepository(database: Database): RewindJobRepository {
	return { create, find, claimNext, finish, fail };

	async function create(job: NewRewindJob): Promise<RewindJobId> {
		const values = { ownerId: job.ownerId, folderId: job.folderId, rewindTo: job.at, itemIds: [...job.itemIds], requestId: job.requestId };
		const [row] = await database.insert(rewindJobs).values(values).returning({ id: rewindJobs.id });

		if (row === undefined) {
			throw new Error('Inserting the rewind job returned no row');
		}

		return rewindJobIdSchema.parse(row.id);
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
	async function claimNext(): Promise<ClaimedRewindJob | null> {
		const oldestPending = database
			.select({ id: rewindJobs.id })
			.from(rewindJobs)
			.where(eq(rewindJobs.status, 'pending'))
			.orderBy(asc(rewindJobs.createdAt))
			.limit(1)
			.for('update', { skipLocked: true });
		const [row] = await database
			.update(rewindJobs)
			.set({ status: 'running' })
			.where(eq(rewindJobs.id, sql`(${oldestPending})`))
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
		};
	}

	async function finish(jobId: RewindJobId, result: RewindResult): Promise<void> {
		await database
			.update(rewindJobs)
			.set({ status: 'done', result, finishedAt: sql`now()` })
			.where(eq(rewindJobs.id, jobId));
	}

	async function fail(jobId: RewindJobId): Promise<void> {
		await database
			.update(rewindJobs)
			.set({ status: 'failed', finishedAt: sql`now()` })
			.where(eq(rewindJobs.id, jobId));
	}
}
