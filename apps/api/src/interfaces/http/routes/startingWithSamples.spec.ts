import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, folderSchema } from '@archeion/shared';

import { createApiActions, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';

describe('starting with samples', () => {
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

	it('writes the sample drive into a folder of its own, through the usual uploads and on the quota', async () => {
		const response = await actions.send(ana, 'POST', API_PATHS.meSamples, { folderName: 'Exemplos' });
		const folder = folderSchema.parse(response.json());
		const usage = await actions.readUsage(ana);

		expect(response.statusCode).toBe(201);
		expect(folder.name).toBe('Exemplos');
		expect(await actions.listNames(ana, ana.rootFolderId)).toEqual(['folder:Exemplos']);
		expect(await actions.listNames(ana, folder.id)).toEqual(
			expect.arrayContaining(['folder:Finanças', 'folder:Fotos', 'file:Roteiro Lisboa 2025.md']),
		);
		expect(usage.usedBytes).toBeGreaterThan(0);
	}, 60_000);

	it('refuses a folder name the drive would not take', async () => {
		expect((await actions.send(ana, 'POST', API_PATHS.meSamples, { folderName: 'a/b' })).statusCode).toBe(400);
	});
});
