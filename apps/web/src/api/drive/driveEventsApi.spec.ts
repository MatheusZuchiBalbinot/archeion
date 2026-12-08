import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { API_PATHS, nodeIdSchema, type DriveChange } from '@archeion/shared';

import { FakeEventSource } from '@/test/fakeEventSource';

import { createDriveEvents, type DriveEventHandlers, type DriveEvents } from './driveEventsApi';

const FOLDER_ID = nodeIdSchema.parse('01900000-0000-7000-8000-000000000001');
const JOB_ID = '01900000-0000-7000-8000-0000000000c0';
const RENAMED: DriveChange = { type: 'item_renamed', folderIds: [FOLDER_ID], jobId: null };
const COPY_PROGRESSED: DriveChange = { type: 'copy_progressed', folderIds: [FOLDER_ID], jobId: JOB_ID };

describe('the drive event stream', () => {
	let driveEvents: DriveEvents;
	let changes: Array<DriveChange>;
	let resyncs: number;
	let handlers: DriveEventHandlers;

	beforeEach(() => {
		driveEvents = createDriveEvents((url) => new FakeEventSource(url));
		changes = [];
		resyncs = 0;
		handlers = { onChange: (change) => changes.push(change), onResync: () => (resyncs += 1) };
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('opens the stream of the API and hands over each change', () => {
		driveEvents.connect(handlers);

		const source = FakeEventSource.last();

		source.open();
		source.emit('change', RENAMED);

		expect(source.url).toBe(API_PATHS.driveEvents);
		expect(changes).toEqual([RENAMED]);
		expect(resyncs).toBe(0);
	});

	it('asks for everything again when the API says so, and when the stream comes back after a drop', () => {
		driveEvents.connect(handlers);

		const source = FakeEventSource.last();

		source.open();
		source.emit('resync', {});
		source.drop();
		source.open();

		expect(resyncs).toBe(2);
	});

	it('ignores a message it cannot read', () => {
		driveEvents.connect(handlers);
		FakeEventSource.last().emit('change', { type: 'not_an_event' });

		expect(changes).toEqual([]);
	});

	it('opens a new stream a while after the API refused one, and none once closed', () => {
		vi.useFakeTimers();

		const disconnect = driveEvents.connect(handlers);

		FakeEventSource.last().refuse();
		vi.advanceTimersByTime(60_000);

		expect(FakeEventSource.opened).toHaveLength(2);

		disconnect();
		FakeEventSource.last().refuse();
		vi.advanceTimersByTime(60_000);

		expect(FakeEventSource.opened).toHaveLength(2);
		expect(FakeEventSource.last().readyState).toBe(FakeEventSource.CLOSED);
	});

	it("wakes whoever waits for a job at the job's next change", async () => {
		driveEvents.connect(handlers);
		FakeEventSource.last().open();

		const waiting = driveEvents.waitForJobChange(JOB_ID);

		FakeEventSource.last().emit('change', COPY_PROGRESSED);

		await expect(waiting).resolves.toBeUndefined();
	});

	it('does not wait for a change to a job that came before the wait', async () => {
		driveEvents.connect(handlers);
		FakeEventSource.last().open();
		FakeEventSource.last().emit('change', COPY_PROGRESSED);

		await expect(driveEvents.waitForJobChange(JOB_ID)).resolves.toBeUndefined();
	});

	it('waits for a job a long while with the stream open, and only a moment without it', async () => {
		vi.useFakeTimers();
		driveEvents.connect(handlers);

		let hasEnded = false;

		void driveEvents.waitForJobChange(JOB_ID).then(() => (hasEnded = true));
		await vi.advanceTimersByTimeAsync(1000);

		expect(hasEnded).toBe(true);

		hasEnded = false;
		FakeEventSource.last().open();
		void driveEvents.waitForJobChange(JOB_ID).then(() => (hasEnded = true));
		await vi.advanceTimersByTimeAsync(1000);

		expect(hasEnded).toBe(false);

		await vi.advanceTimersByTimeAsync(15_000);

		expect(hasEnded).toBe(true);
	});
});
