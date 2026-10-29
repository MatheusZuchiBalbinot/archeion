import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, MAX_ITEMS_PER_USER, usageResponseSchema, USER_QUOTA_BYTES, type UsageResponse } from '@archeion/shared';

import { createApiActions, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';

describe('usage', () => {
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

	async function readUsage(person: Person): Promise<UsageResponse> {
		const response = await actions.send(person, 'GET', API_PATHS.meUsage);

		expect(response.statusCode).toBe(200);

		return usageResponseSchema.parse(response.json());
	}

	it('starts empty, with the limits of the account', async () => {
		expect(await readUsage(ana)).toEqual({
			usedBytes: 0,
			quotaBytes: USER_QUOTA_BYTES,
			itemCount: 0,
			itemLimit: MAX_ITEMS_PER_USER,
			byContentType: [],
		});
	});

	it('counts the folders and the bytes of the files, and only those of the person asking', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');

		await actions.createFolder(ana, ana.rootFolderId, 'Casa');
		await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', SAMPLE_FILES.pdf);

		expect(await readUsage(ana)).toMatchObject({
			usedBytes: SAMPLE_FILES.pdf.byteLength,
			itemCount: 2,
			byContentType: [{ contentType: 'application/pdf', bytes: SAMPLE_FILES.pdf.byteLength, files: 1 }],
		});
		expect(await readUsage(bruno)).toMatchObject({ usedBytes: 0, itemCount: 0 });
	});

	it('asks for a session', async () => {
		const response = await testApp.app.inject({ method: 'GET', url: API_PATHS.meUsage });

		expect(response.statusCode).toBe(401);
	});
});
