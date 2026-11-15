import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	fillPath,
	folderSchema,
	nodeActivitySchema,
	nodePageSchema,
	rewindJobSchema,
	rewindJobStartedSchema,
	rewindPlanSchema,
	type RewindJob,
	type RewindPlan,
} from '@archeion/shared';

import { REWIND_RECLAIM_AFTER_SECONDS } from '../../../application/rewind/rewindPolicy';
import { buildWorkerTasks } from '../../../composition/workerTasks';
import { createDatabase } from '../../../infrastructure/database/database';
import { createRewindJobRepository } from '../../../infrastructure/database/drizzleRewindJobRepository';
import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, QUIET_FAILURE_LOG, type TestApp } from '../../../test/buildTestApp';

const FIRST_DRAFT = new TextEncoder().encode('Lisboa: Belém de manhã.\n');
const SECOND_DRAFT = new TextEncoder().encode('Lisboa: Belém de manhã, Alfama à tarde, fado à noite.\n');
const NOTES = new TextEncoder().encode('Levar adaptador de tomada.\n');
// Room between the moment and what happens before and after it, so their times never tie.
const TICK_MS = 30;

function pause(): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, TICK_MS));
}

describe('rewind', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let ana: Person;

	beforeEach(async () => {
		testApp = await buildTestApp();
		actions = createApiActions(testApp);
		ana = await actions.signInPerson('ana@example.com');
	});

	afterEach(async () => {
		await testApp.close();
	});

	function rewindPath(folderId: string): string {
		return fillPath(API_PATHS.folderRewind, { folderId });
	}

	// Confirms the plan, as the page does, then runs it as the worker would; answers how it went.
	async function confirmAndRun(folderId: string, at: string, itemIds: ReadonlyArray<string>): Promise<RewindJob> {
		const started = await actions.send(ana, 'POST', rewindPath(folderId), { at, itemIds });

		expect(started.statusCode).toBe(202);

		const { jobId } = rewindJobStartedSchema.parse(started.json());
		const workerInput = {
			pool: testApp.database.pool,
			storage: testApp.storage.storage,
			contentSigner: testApp.storage.signer,
			failureLog: QUIET_FAILURE_LOG,
		};

		expect(await buildWorkerTasks(workerInput).runRewindJobs()).toEqual({ status: 'done', jobId });

		return rewindJobSchema.parse((await actions.send(ana, 'GET', fillPath(API_PATHS.rewindJob, { jobId }))).json());
	}

	function idsOf(plan: RewindPlan): ReadonlyArray<string> {
		return [...plan.versions, ...plan.restores, ...plan.removals].map((item) => item.id);
	}

	it('puts a folder back as it was: the content a file had, what was deleted since and what was made since', async () => {
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');
		const plan = await actions.uploadFile(ana, trip.id, 'roteiro.txt', FIRST_DRAFT);
		const notes = await actions.uploadFile(ana, trip.id, 'notas.txt', NOTES);

		await pause();
		const at = new Date().toISOString();

		await pause();

		await actions.uploadFile(ana, trip.id, 'roteiro.txt', SECOND_DRAFT, 'replace');
		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: notes.id }));
		await actions.uploadFile(ana, trip.id, 'novo.txt', NOTES);

		const extra = folderSchema.parse((await actions.send(ana, 'POST', API_PATHS.folders, { parentId: trip.id, name: 'Extra' })).json());

		await actions.uploadFile(ana, extra.id, 'dentro.txt', NOTES);

		const planned = rewindPlanSchema.parse((await actions.send(ana, 'GET', `${rewindPath(trip.id)}?at=${encodeURIComponent(at)}`)).json());

		expect(planned.versions.map((item) => item.name)).toEqual(['roteiro.txt']);
		expect(planned.restores.map((item) => item.name)).toEqual(['notas.txt']);
		// Only the top of a new branch: trashing Extra takes what is inside.
		expect(planned.removals.map((item) => item.name)).toEqual(['Extra', 'novo.txt']);

		const job = await confirmAndRun(trip.id, at, idsOf(planned));

		expect(job).toEqual({ status: 'done', result: { versions: 1, restores: 1, removals: 2, skipped: 0 } });
		expect(await actions.listNames(ana, trip.id)).toEqual(['file:notas.txt', 'file:roteiro.txt']);

		const children = nodePageSchema.parse((await actions.send(ana, 'GET', fillPath(API_PATHS.folderChildren, { folderId: trip.id }))).json());
		const roteiro = children.items.find((item) => item.id === plan.id);

		// The first draft is back; the second is a version now, still there to restore.
		expect(roteiro?.kind === 'file' ? roteiro.sizeBytes : null).toBe(FIRST_DRAFT.length);

		// The folder's history says it was taken back, and to when.
		const activity = nodeActivitySchema.parse((await actions.send(ana, 'GET', fillPath(API_PATHS.nodeActivity, { nodeId: trip.id }))).json());

		expect(activity.items[0]).toMatchObject({ kind: 'rewound', rewoundTo: new Date(at).toISOString() });
	});

	it('takes only a moment in the past the trash still keeps, and keeps a folder to its owner', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');
		const future = new Date(Date.now() + 60_000).toISOString();
		const tooOld = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString();
		const now = new Date().toISOString();

		expect(errorCodeOf(await actions.send(ana, 'GET', `${rewindPath(trip.id)}?at=${encodeURIComponent(future)}`))).toBe('invalid_rewind_date');
		expect(errorCodeOf(await actions.send(ana, 'POST', rewindPath(trip.id), { at: tooOld, itemIds: [trip.id] }))).toBe('invalid_rewind_date');
		expect((await actions.send(bruno, 'GET', `${rewindPath(trip.id)}?at=${encodeURIComponent(now)}`)).statusCode).toBe(404);
	});

	it('takes one rewind at a time per owner, and the next once the worker ran the first', async () => {
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');
		const notes = await actions.uploadFile(ana, trip.id, 'notas.txt', NOTES);
		const at = new Date(Date.now() - 60_000).toISOString();
		const request = { at, itemIds: [notes.id] };
		const first = await actions.send(ana, 'POST', rewindPath(trip.id), request);
		const second = await actions.send(ana, 'POST', rewindPath(trip.id), request);

		expect(first.statusCode).toBe(202);
		expect(second.statusCode).toBe(409);
		expect(errorCodeOf(second)).toBe('rewind_in_progress');

		const workerInput = {
			pool: testApp.database.pool,
			storage: testApp.storage.storage,
			contentSigner: testApp.storage.signer,
			failureLog: QUIET_FAILURE_LOG,
		};

		await buildWorkerTasks(workerInput).runRewindJobs();

		expect((await actions.send(ana, 'POST', rewindPath(trip.id), request)).statusCode).toBe(202);
	});

	// A worker that stopped during a rewind (a deploy, a crash) left it running: once its claim is old,
	// the next round takes it again, and the owner is not stuck on it.
	it('takes again a rewind left running by a worker that stopped, once its claim is old', async () => {
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');
		const notes = await actions.uploadFile(ana, trip.id, 'notas.txt', NOTES);
		const request = { at: new Date(Date.now() - 60_000).toISOString(), itemIds: [notes.id] };
		const started = await actions.send(ana, 'POST', rewindPath(trip.id), request);
		const { jobId } = rewindJobStartedSchema.parse(started.json());
		const workerInput = {
			pool: testApp.database.pool,
			storage: testApp.storage.storage,
			contentSigner: testApp.storage.signer,
			failureLog: QUIET_FAILURE_LOG,
		};
		const tasks = buildWorkerTasks(workerInput);

		await createRewindJobRepository(createDatabase(testApp.database.pool)).claimNext(REWIND_RECLAIM_AFTER_SECONDS);

		expect(await tasks.runRewindJobs()).toEqual({ status: 'idle' });

		await testApp.database.pool.query(`update rewind_jobs set claimed_at = now() - make_interval(secs => $1)`, [REWIND_RECLAIM_AFTER_SECONDS * 2]);

		expect(await tasks.runRewindJobs()).toEqual({ status: 'done', jobId });
		expect((await actions.send(ana, 'POST', rewindPath(trip.id), request)).statusCode).toBe(202);
	});

	it('changes only the items of the plan the person confirmed, whatever else changed since', async () => {
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');
		const notes = await actions.uploadFile(ana, trip.id, 'notas.txt', NOTES);

		await pause();
		const at = new Date().toISOString();

		await pause();
		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: notes.id }));

		const confirmed = rewindPlanSchema.parse((await actions.send(ana, 'GET', `${rewindPath(trip.id)}?at=${encodeURIComponent(at)}`)).json());

		// Made after the plan was confirmed: the rewind leaves it alone.
		await actions.uploadFile(ana, trip.id, 'depois.txt', NOTES);

		const job = await confirmAndRun(trip.id, at, idsOf(confirmed));

		expect(job).toEqual({ status: 'done', result: { versions: 0, restores: 1, removals: 0, skipped: 0 } });
		expect(await actions.listNames(ana, trip.id)).toEqual(['file:depois.txt', 'file:notas.txt']);
	});
});
