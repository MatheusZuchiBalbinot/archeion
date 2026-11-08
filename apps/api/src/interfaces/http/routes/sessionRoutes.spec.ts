import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	fillPath,
	MAX_AI_REQUESTS_PER_DAY,
	MAX_ITEMS_PER_USER,
	meResponseSchema,
	usageResponseSchema,
	USER_QUOTA_BYTES,
	type UsageResponse,
} from '@archeion/shared';

import { createApiActions, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';
import { createScriptedAssistant } from '../../../test/scriptedAssistantModel';

const QUESTION = { messages: [{ role: 'user', content: 'Onde está o contrato?' }], timeZone: 'America/Sao_Paulo' };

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
			trashBytes: 0,
			trashFiles: 0,
			versionBytes: 0,
			aiRequestsToday: 0,
			aiRequestsPerDay: MAX_AI_REQUESTS_PER_DAY,
		});
	});

	it('counts nothing on the AI allowance when the server has no model', async () => {
		const response = await actions.send(ana, 'POST', API_PATHS.assistantMessages, QUESTION);

		expect(response.statusCode).toBe(503);
		expect(await readUsage(ana)).toMatchObject({ aiRequestsToday: 0 });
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

	it('counts the trash and the earlier versions apart from the files in the drive', async () => {
		await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', SAMPLE_FILES.pdf);
		const gone = await actions.uploadFile(ana, ana.rootFolderId, 'nota.txt', SAMPLE_FILES.text);

		await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', SAMPLE_FILES.pdf, 'replace');
		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: gone.id }));

		expect(await readUsage(ana)).toMatchObject({
			byContentType: [{ contentType: 'application/pdf', bytes: SAMPLE_FILES.pdf.byteLength, files: 1 }],
			trashBytes: SAMPLE_FILES.text.byteLength,
			trashFiles: 1,
			versionBytes: SAMPLE_FILES.pdf.byteLength,
		});
	});

	it('counts each request to the model, for the person who asked', async () => {
		const withModel = await buildTestApp({}, createScriptedAssistant([]).model);
		const withModelActions = createApiActions(withModel);

		try {
			const carla = await withModelActions.signInPerson('carla@example.com');
			const daniel = await withModelActions.signInPerson('daniel@example.com');

			expect((await withModelActions.send(carla, 'POST', API_PATHS.assistantMessages, QUESTION)).statusCode).toBe(200);

			const carlaUsage = usageResponseSchema.parse((await withModelActions.send(carla, 'GET', API_PATHS.meUsage)).json());
			const danielUsage = usageResponseSchema.parse((await withModelActions.send(daniel, 'GET', API_PATHS.meUsage)).json());

			expect(carlaUsage.aiRequestsToday).toBe(1);
			expect(danielUsage.aiRequestsToday).toBe(0);
		} finally {
			await withModel.close();
		}
	});

	it('asks for a session', async () => {
		const response = await testApp.app.inject({ method: 'GET', url: API_PATHS.meUsage });

		expect(response.statusCode).toBe(401);
	});
});

describe('the signed-in person', () => {
	it('says whether the assistant is set up on this server', async () => {
		const withoutModel = await buildTestApp();
		const withModel = await buildTestApp({}, createScriptedAssistant([]).model);

		try {
			for (const [testApp, isAssistantAvailable] of [
				[withoutModel, false],
				[withModel, true],
			] as const) {
				const actions = createApiActions(testApp);
				const ana = await actions.signInPerson('ana@example.com');
				const me = meResponseSchema.parse((await actions.send(ana, 'GET', API_PATHS.me)).json());

				expect(me).toMatchObject({ email: 'ana@example.com', isAssistantAvailable });
			}
		} finally {
			await withoutModel.close();
			await withModel.close();
		}
	});
});
