import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { API_PATHS, fillPath } from '@archeion/shared';

import { buildRepositories } from '../../composition/repositories';
import { NOTIFY_CHANNEL, WORK_QUEUE } from '../../constants/archeion';
import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, QUIET_FAILURE_LOG, type TestApp } from '../../test/buildTestApp';
import { SAMPLE_FILES } from '../../test/sampleFiles';
import { listenToChannel, type ChannelListener } from './channelListener';
import { createDatabase } from './database';
import { toNodeId, toUserId } from './rowMapping';

const WAIT = { timeout: 5000, interval: 20 };

describe('waking the worker', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let ana: Person;
	let listener: ChannelListener;
	let heard: Array<string>;

	beforeEach(async () => {
		testApp = await buildTestApp();
		actions = createApiActions(testApp);
		ana = await actions.signInPerson('ana@example.com');
		heard = [];

		const input = {
			pool: testApp.database.pool,
			channel: NOTIFY_CHANNEL.work,
			onNotification: (queue: string) => heard.push(queue),
		};

		listener = listenToChannel({
			...input,
			onListening: () => undefined,
			failureLog: QUIET_FAILURE_LOG,
			relistenDelayMs: 20,
		});
		await vi.waitFor(async () => {
			const result = await testApp.database.pool.query(
				`select 1 from pg_stat_activity where datname = current_database() and query like 'listen %'`,
			);

			expect(result.rowCount).toBe(1);
		}, WAIT);
	});

	afterEach(async () => {
		listener.close();
		await testApp.close();
	});

	it('tells the worker of a folder copy whose files wait for it', async () => {
		const folder = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');

		await actions.uploadFile(ana, folder.id, 'roteiro.pdf', SAMPLE_FILES.pdf);
		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeCopy, { nodeId: folder.id }));

		await vi.waitFor(() => expect(heard).toContain(WORK_QUEUE.copies), WAIT);
	});

	it('tells the worker of a confirmed rewind', async () => {
		const { rewindJobs } = buildRepositories(createDatabase(testApp.database.pool));
		const job = {
			ownerId: toUserId(ana.id),
			folderId: toNodeId(ana.rootFolderId),
			at: new Date(),
			itemIds: [],
			requestId: 'request-1',
		};

		await rewindJobs.create(job);

		await vi.waitFor(() => expect(heard).toEqual([WORK_QUEUE.rewinds]), WAIT);
	});

	it('tells the worker of an event with consumers to hand it to', async () => {
		await actions.uploadFile(ana, ana.rootFolderId, 'roteiro.pdf', SAMPLE_FILES.pdf);

		await vi.waitFor(() => expect(heard).toContain(WORK_QUEUE.deliveries), WAIT);
		expect(heard).not.toContain(WORK_QUEUE.copies);
	});
});
