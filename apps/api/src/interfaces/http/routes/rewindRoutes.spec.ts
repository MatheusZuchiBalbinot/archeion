import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillApiPath, folderSchema, nodeActivitySchema, nodePageSchema, rewindPlanSchema, rewindResultSchema } from '@archeion/shared';

import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';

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
		return fillApiPath(API_PATHS.folderRewind, { folderId });
	}

	it('puts a folder back as it was: the content a file had, what was deleted since and what was made since', async () => {
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');
		const plan = await actions.uploadFile(ana, trip.id, 'roteiro.txt', FIRST_DRAFT);
		const notes = await actions.uploadFile(ana, trip.id, 'notas.txt', NOTES);

		await pause();
		const at = new Date().toISOString();

		await pause();

		await actions.uploadFile(ana, trip.id, 'roteiro.txt', SECOND_DRAFT, 'replace');
		await actions.send(ana, 'POST', fillApiPath(API_PATHS.nodeTrash, { nodeId: notes.id }));
		await actions.uploadFile(ana, trip.id, 'novo.txt', NOTES);

		const extra = folderSchema.parse((await actions.send(ana, 'POST', API_PATHS.folders, { parentId: trip.id, name: 'Extra' })).json());

		await actions.uploadFile(ana, extra.id, 'dentro.txt', NOTES);

		const planned = rewindPlanSchema.parse((await actions.send(ana, 'GET', `${rewindPath(trip.id)}?at=${encodeURIComponent(at)}`)).json());

		expect(planned.versions.map((item) => item.name)).toEqual(['roteiro.txt']);
		expect(planned.restores.map((item) => item.name)).toEqual(['notas.txt']);
		// Only the top of a new branch: trashing Extra takes what is inside.
		expect(planned.removals.map((item) => item.name)).toEqual(['Extra', 'novo.txt']);

		const applied = await actions.send(ana, 'POST', rewindPath(trip.id), { at });

		expect(rewindResultSchema.parse(applied.json())).toEqual({ versions: 1, restores: 1, removals: 2, skipped: 0 });
		expect(await actions.listNames(ana, trip.id)).toEqual(['file:notas.txt', 'file:roteiro.txt']);

		const children = nodePageSchema.parse((await actions.send(ana, 'GET', fillApiPath(API_PATHS.folderChildren, { folderId: trip.id }))).json());
		const roteiro = children.items.find((item) => item.id === plan.id);

		// The first draft is back; the second is a version now, still there to restore.
		expect(roteiro?.kind === 'file' ? roteiro.sizeBytes : null).toBe(FIRST_DRAFT.length);

		// The folder's history says it was taken back, and to when.
		const activity = nodeActivitySchema.parse((await actions.send(ana, 'GET', fillApiPath(API_PATHS.nodeActivity, { nodeId: trip.id }))).json());

		expect(activity.items[0]).toMatchObject({ kind: 'rewound', rewoundTo: new Date(at).toISOString() });
	});

	it('takes only a moment in the past the trash still keeps, and keeps a folder to its owner', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');
		const future = new Date(Date.now() + 60_000).toISOString();
		const tooOld = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString();
		const now = new Date().toISOString();

		expect(errorCodeOf(await actions.send(ana, 'GET', `${rewindPath(trip.id)}?at=${encodeURIComponent(future)}`))).toBe('invalid_rewind_date');
		expect(errorCodeOf(await actions.send(ana, 'POST', rewindPath(trip.id), { at: tooOld }))).toBe('invalid_rewind_date');
		expect((await actions.send(bruno, 'GET', `${rewindPath(trip.id)}?at=${encodeURIComponent(now)}`)).statusCode).toBe(404);
	});
});
