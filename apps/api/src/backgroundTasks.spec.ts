import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { StartupTasks } from './composition/startupTasks';
import { CONTENT_INDEX_BUSY_DELAY_MS, CONTENT_INDEX_IDLE_DELAY_MS, DAILY_CLEANUP_INTERVAL_MS, startBackgroundTasks } from './backgroundTasks';

const NO_FILES = { indexed: 0, failures: [] };
const SOME_FILES = { indexed: 3, failures: [] };
const NOTHING_PURGED = { owners: 0, removedItems: 0 };

type FakeTasks = {
	readonly [Name in keyof StartupTasks]: ReturnType<typeof vi.fn<StartupTasks[Name]>>;
};

function fakeTasks(): FakeTasks {
	return {
		purgeObjectDeletions: vi.fn<StartupTasks['purgeObjectDeletions']>().mockResolvedValue(0),
		purgeExpiredTrash: vi.fn<StartupTasks['purgeExpiredTrash']>().mockResolvedValue(NOTHING_PURGED),
		purgeOldEvents: vi.fn<StartupTasks['purgeOldEvents']>().mockResolvedValue(0),
		indexUnreadContents: vi.fn<StartupTasks['indexUnreadContents']>().mockResolvedValue(NO_FILES),
	};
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
		const stop = startBackgroundTasks(tasks, silentLog);

		await vi.advanceTimersByTimeAsync(0);

		expect(tasks.purgeObjectDeletions).toHaveBeenCalledOnce();
		expect(tasks.purgeExpiredTrash).toHaveBeenCalledOnce();
		expect(tasks.purgeOldEvents).toHaveBeenCalledOnce();

		await vi.advanceTimersByTimeAsync(DAILY_CLEANUP_INTERVAL_MS);

		expect(tasks.purgeObjectDeletions).toHaveBeenCalledTimes(2);
		expect(tasks.purgeExpiredTrash).toHaveBeenCalledTimes(2);
		await stop();
	});

	it('reads new files in rounds, right away again while files are waiting', async () => {
		const tasks = fakeTasks();

		tasks.indexUnreadContents.mockResolvedValueOnce(SOME_FILES);

		const stop = startBackgroundTasks(tasks, silentLog);

		await vi.advanceTimersByTimeAsync(CONTENT_INDEX_IDLE_DELAY_MS);

		expect(tasks.indexUnreadContents).toHaveBeenCalledOnce();

		await vi.advanceTimersByTimeAsync(CONTENT_INDEX_BUSY_DELAY_MS);

		expect(tasks.indexUnreadContents).toHaveBeenCalledTimes(2);
		await stop();
	});

	it('keeps reading after a round fails', async () => {
		const tasks = fakeTasks();

		tasks.indexUnreadContents.mockRejectedValueOnce(new Error('storage down'));

		const stop = startBackgroundTasks(tasks, silentLog);

		await vi.advanceTimersByTimeAsync(CONTENT_INDEX_IDLE_DELAY_MS * 2);

		expect(tasks.indexUnreadContents).toHaveBeenCalledTimes(2);
		await stop();
	});

	it('runs nothing more once stopped', async () => {
		const tasks = fakeTasks();
		const stop = startBackgroundTasks(tasks, silentLog);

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

		const stop = startBackgroundTasks(tasks, silentLog);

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
