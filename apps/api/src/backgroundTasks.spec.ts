import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { nodeIdSchema, rewindJobIdSchema, userIdSchema } from '@archeion/shared';

import type { UsageDrift } from './application/operations/usageAudit';
import type { WorkerTasks } from './composition/workerTasks';
import { WORK_QUEUE } from './constants/archeion';
import { domainEventIdSchema } from './domain/events/domainEventId';
import {
	CONTENT_INDEX_BUSY_DELAY_MS,
	CONTENT_INDEX_IDLE_DELAY_MS,
	COPY_BUSY_DELAY_MS,
	COPY_IDLE_DELAY_MS,
	DAILY_CLEANUP_INTERVAL_MS,
	DELIVERY_BUSY_DELAY_MS,
	DELIVERY_IDLE_DELAY_MS,
	HEARTBEAT_INTERVAL_MS,
	REWIND_BUSY_DELAY_MS,
	REWIND_IDLE_DELAY_MS,
	startBackgroundTasks,
} from './backgroundTasks';

const NO_FILES = { indexed: 0, failures: [] };
const SOME_FILES = { indexed: 3, failures: [] };
const NOTHING_PURGED = { owners: 0, removedItems: 0, failures: [] };

type FakeTasks = {
	readonly [Name in keyof WorkerTasks]: ReturnType<typeof vi.fn<WorkerTasks[Name]>>;
};

function fakeTasks(): FakeTasks {
	return {
		purgeObjectDeletions: vi.fn<WorkerTasks['purgeObjectDeletions']>().mockResolvedValue(0),
		purgeExpiredTrash: vi.fn<WorkerTasks['purgeExpiredTrash']>().mockResolvedValue(NOTHING_PURGED),
		purgeOldEvents: vi.fn<WorkerTasks['purgeOldEvents']>().mockResolvedValue(0),
		indexUnreadContents: vi.fn<WorkerTasks['indexUnreadContents']>().mockResolvedValue(NO_FILES),
		runRewindJobs: vi.fn<WorkerTasks['runRewindJobs']>().mockResolvedValue({ status: 'idle' }),
		runCopyJobs: vi.fn<WorkerTasks['runCopyJobs']>().mockResolvedValue({ status: 'idle' }),
		runDeliveries: vi.fn<WorkerTasks['runDeliveries']>().mockResolvedValue({ status: 'idle' }),
		runCleanupAlone: vi.fn<WorkerTasks['runCleanupAlone']>().mockImplementation(runNow),
		recordHeartbeat: vi.fn<WorkerTasks['recordHeartbeat']>().mockResolvedValue(undefined),
		releaseStaleUploads: vi.fn<WorkerTasks['releaseStaleUploads']>().mockResolvedValue({ owners: 0, failures: [] }),
		findUsageDrift: vi.fn<WorkerTasks['findUsageDrift']>().mockResolvedValue([]),
	};
}

async function runNow(work: () => Promise<void>): Promise<boolean> {
	await work();

	return true;
}

const silentLog = { info: vi.fn(), warn: vi.fn() };

describe('startBackgroundTasks', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('clears the queued deletions and the expired trash as it starts, then again once a day', async () => {
		const tasks = fakeTasks();
		const { stop } = startBackgroundTasks(tasks, silentLog);

		await vi.advanceTimersByTimeAsync(0);

		expect(tasks.purgeObjectDeletions).toHaveBeenCalledOnce();
		expect(tasks.purgeExpiredTrash).toHaveBeenCalledOnce();
		expect(tasks.purgeOldEvents).toHaveBeenCalledOnce();
		expect(tasks.releaseStaleUploads).toHaveBeenCalledOnce();
		expect(tasks.findUsageDrift).toHaveBeenCalledOnce();

		await vi.advanceTimersByTimeAsync(DAILY_CLEANUP_INTERVAL_MS);

		expect(tasks.purgeObjectDeletions).toHaveBeenCalledTimes(2);
		expect(tasks.purgeExpiredTrash).toHaveBeenCalledTimes(2);
		await stop();
	});

	it('tells each owner whose usage counters drifted, without stopping the cleanup when the check fails', async () => {
		const tasks = fakeTasks();
		const log = { info: vi.fn(), warn: vi.fn() };
		const drift: UsageDrift = {
			ownerId: userIdSchema.parse('00000000-0000-4000-8000-000000000001'),
			items: { counted: 3, actual: 2 },
			usedBytes: { counted: 10, actual: 10 },
			reservedBytes: { counted: 0, actual: 0 },
		};

		tasks.findUsageDrift.mockResolvedValueOnce([drift]).mockRejectedValueOnce(new Error('database is down'));

		const { stop } = startBackgroundTasks(tasks, log);

		await vi.advanceTimersByTimeAsync(0);

		expect(log.warn).toHaveBeenCalledWith(drift, 'the usage counters of an owner do not match their items');

		await vi.advanceTimersByTimeAsync(DAILY_CLEANUP_INTERVAL_MS);

		expect(log.warn).toHaveBeenCalledWith(
			expect.objectContaining({ err: expect.any(Error) }),
			'could not check the usage counters',
		);
		await stop();
	});

	it('leaves the daily cleanup to the worker already running it', async () => {
		const tasks = fakeTasks();

		tasks.runCleanupAlone.mockResolvedValueOnce(false);

		const { stop } = startBackgroundTasks(tasks, silentLog);

		await vi.advanceTimersByTimeAsync(0);

		expect(tasks.purgeExpiredTrash).not.toHaveBeenCalled();
		expect(tasks.purgeObjectDeletions).not.toHaveBeenCalled();
		await stop();
	});

	it('reads new files in rounds, right away again while files are waiting', async () => {
		const tasks = fakeTasks();

		tasks.indexUnreadContents.mockResolvedValueOnce(SOME_FILES);

		const { stop } = startBackgroundTasks(tasks, silentLog);

		await vi.advanceTimersByTimeAsync(CONTENT_INDEX_IDLE_DELAY_MS);

		expect(tasks.indexUnreadContents).toHaveBeenCalledOnce();

		await vi.advanceTimersByTimeAsync(CONTENT_INDEX_BUSY_DELAY_MS);

		expect(tasks.indexUnreadContents).toHaveBeenCalledTimes(2);
		await stop();
	});

	it('runs a confirmed rewind once one waits, and the next right after it', async () => {
		const tasks = fakeTasks();
		const jobId = rewindJobIdSchema.parse('01900000-0000-7000-8000-0000000000aa');

		tasks.runRewindJobs.mockResolvedValueOnce({ status: 'done', jobId });

		const { stop } = startBackgroundTasks(tasks, silentLog);

		await vi.advanceTimersByTimeAsync(REWIND_IDLE_DELAY_MS);

		expect(tasks.runRewindJobs).toHaveBeenCalledOnce();

		await vi.advanceTimersByTimeAsync(REWIND_BUSY_DELAY_MS);

		expect(tasks.runRewindJobs).toHaveBeenCalledTimes(2);
		await stop();
	});

	it('copies the files of a folder copy one after the other, and looks again a moment later once none waits', async () => {
		const tasks = fakeTasks();
		const nodeId = nodeIdSchema.parse('01900000-0000-7000-8000-0000000000ab');

		tasks.runCopyJobs
			.mockResolvedValueOnce({ status: 'done', nodeId })
			.mockResolvedValueOnce({ status: 'done', nodeId });

		const { stop } = startBackgroundTasks(tasks, silentLog);

		await vi.advanceTimersByTimeAsync(COPY_IDLE_DELAY_MS);

		expect(tasks.runCopyJobs).toHaveBeenCalledOnce();

		await vi.advanceTimersByTimeAsync(COPY_BUSY_DELAY_MS);
		await vi.advanceTimersByTimeAsync(COPY_BUSY_DELAY_MS);

		expect(tasks.runCopyJobs).toHaveBeenCalledTimes(3);

		await vi.advanceTimersByTimeAsync(COPY_IDLE_DELAY_MS);

		expect(tasks.runCopyJobs).toHaveBeenCalledTimes(4);
		await stop();
	});

	it('delivers the events waiting one after the other, and looks again a moment later once none waits', async () => {
		const tasks = fakeTasks();
		const failed = {
			status: 'failed',
			consumer: 'account_email',
			eventId: domainEventIdSchema.parse(randomUUID()),
			error: new Error('smtp'),
			isSetAside: false,
		} as const;

		tasks.runDeliveries
			.mockResolvedValueOnce({ status: 'done', consumer: 'product_metrics' })
			.mockResolvedValueOnce(failed);

		const { stop } = startBackgroundTasks(tasks, silentLog);

		await vi.advanceTimersByTimeAsync(DELIVERY_IDLE_DELAY_MS);

		expect(tasks.runDeliveries).toHaveBeenCalledOnce();

		await vi.advanceTimersByTimeAsync(DELIVERY_BUSY_DELAY_MS);
		await vi.advanceTimersByTimeAsync(DELIVERY_BUSY_DELAY_MS);

		expect(tasks.runDeliveries).toHaveBeenCalledTimes(3);
		expect(silentLog.warn).toHaveBeenCalledWith(
			expect.objectContaining({ consumer: 'account_email', isSetAside: false }),
			'an event delivery failed',
		);

		await vi.advanceTimersByTimeAsync(DELIVERY_IDLE_DELAY_MS);

		expect(tasks.runDeliveries).toHaveBeenCalledTimes(4);
		await stop();
	});

	it('runs the round of the queue it is woken for at once, without waiting for its next look', async () => {
		const tasks = fakeTasks();
		const { stop, wake } = startBackgroundTasks(tasks, silentLog);

		await vi.advanceTimersByTimeAsync(0);
		wake(WORK_QUEUE.copies);
		await vi.advanceTimersByTimeAsync(0);

		expect(tasks.runCopyJobs).toHaveBeenCalledOnce();
		expect(tasks.runRewindJobs).not.toHaveBeenCalled();
		expect(tasks.runDeliveries).not.toHaveBeenCalled();
		await stop();
	});

	it('runs a round woken while it ran once more right after it', async () => {
		const tasks = fakeTasks();
		const { promise: roundEnd, resolve: endRound } =
			Promise.withResolvers<Awaited<ReturnType<WorkerTasks['runDeliveries']>>>();

		tasks.runDeliveries.mockReturnValueOnce(roundEnd);

		const { stop, wake } = startBackgroundTasks(tasks, silentLog);

		wake(WORK_QUEUE.deliveries);
		await vi.advanceTimersByTimeAsync(0);
		wake(WORK_QUEUE.deliveries);
		endRound({ status: 'idle' });
		await vi.advanceTimersByTimeAsync(0);

		expect(tasks.runDeliveries).toHaveBeenCalledTimes(2);
		await stop();
	});

	it('keeps reading after a round fails', async () => {
		const tasks = fakeTasks();

		tasks.indexUnreadContents.mockRejectedValueOnce(new Error('storage down'));

		const { stop } = startBackgroundTasks(tasks, silentLog);

		await vi.advanceTimersByTimeAsync(CONTENT_INDEX_IDLE_DELAY_MS * 2);

		expect(tasks.indexUnreadContents).toHaveBeenCalledTimes(2);
		await stop();
	});

	// The health reads it: a worker stopped or stuck shows up as a beat grown old.
	it('says it is alive as it starts and then every minute, also after a beat fails', async () => {
		const tasks = fakeTasks();

		tasks.recordHeartbeat.mockRejectedValueOnce(new Error('database down'));

		const { stop } = startBackgroundTasks(tasks, silentLog);

		await vi.advanceTimersByTimeAsync(0);

		expect(tasks.recordHeartbeat).toHaveBeenCalledOnce();

		await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS);

		expect(tasks.recordHeartbeat).toHaveBeenCalledTimes(2);
		await stop();
	});

	it('runs nothing more once stopped', async () => {
		const tasks = fakeTasks();
		const { stop } = startBackgroundTasks(tasks, silentLog);

		await stop();
		await vi.advanceTimersByTimeAsync(DAILY_CLEANUP_INTERVAL_MS);

		expect(tasks.indexUnreadContents).not.toHaveBeenCalled();
		expect(tasks.purgeExpiredTrash).toHaveBeenCalledOnce();
	});

	it('waits, when stopped, for the round already running to finish', async () => {
		const tasks = fakeTasks();
		let finishRound = (): void => undefined;

		tasks.indexUnreadContents.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					finishRound = () => resolve(NO_FILES);
				}),
		);

		const { stop } = startBackgroundTasks(tasks, silentLog);

		await vi.advanceTimersByTimeAsync(CONTENT_INDEX_IDLE_DELAY_MS);

		let isStopped = false;
		const stopping = stop().then(() => {
			isStopped = true;
		});

		await vi.advanceTimersByTimeAsync(0);
		expect(isStopped).toBe(false);

		finishRound();
		await stopping;
		expect(isStopped).toBe(true);
	});
});
