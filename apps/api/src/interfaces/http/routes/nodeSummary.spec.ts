import { afterEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillApiPath, summaryResponseSchema } from '@archeion/shared';

import { buildStartupTasks, type StartupTasks } from '../../../composition';
import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';
import { createScriptedAssistant, SCRIPTED_REPLY, type ScriptedAssistant } from '../../../test/scriptedAssistantModel';

describe('summaries', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let tasks: StartupTasks;

	afterEach(async () => {
		await testApp.close();
	});

	async function start(assistant: ScriptedAssistant | null): Promise<Person> {
		testApp = await buildTestApp({}, assistant?.model);
		actions = createApiActions(testApp);
		tasks = buildStartupTasks({ pool: testApp.database.pool, storage: testApp.storage.storage, signer: testApp.storage.signer });

		return actions.signInPerson('ana@example.com');
	}

	function summarize(person: Person, nodeId: string): ReturnType<ApiActions['send']> {
		return actions.send(person, 'POST', fillApiPath(API_PATHS.nodeSummary, { nodeId }), { language: 'pt-BR' });
	}

	it('sums up a file from the text read from it, sent as data in the person’s language', async () => {
		const assistant = createScriptedAssistant([]);
		const ana = await start(assistant);
		const bills = await actions.uploadFile(ana, ana.rootFolderId, 'contas.csv', SAMPLE_FILES.text);

		await tasks.indexUnreadContents();

		const response = await summarize(ana, bills.id);

		expect(response.statusCode).toBe(200);
		expect(summaryResponseSchema.parse(response.json())).toEqual({ summary: SCRIPTED_REPLY });

		const request = assistant.lastRequest();

		expect(request?.tools).toEqual([]);
		expect(request?.systemPrompt).toContain('Brazilian Portuguese');
		expect(request?.messages[0]?.content).toContain('Contas de outubro');
	});

	it('sums up a folder from what it holds, and says when there is nothing to sum up', async () => {
		const assistant = createScriptedAssistant([]);
		const ana = await start(assistant);
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');
		const empty = await actions.createFolder(ana, ana.rootFolderId, 'Vazia');
		const unread = await actions.uploadFile(ana, ana.rootFolderId, 'roteiro.pdf', SAMPLE_FILES.pdf);

		await actions.uploadFile(ana, trip.id, 'passagens.pdf', SAMPLE_FILES.pdf);

		expect((await summarize(ana, trip.id)).statusCode).toBe(200);
		expect(assistant.lastRequest()?.messages[0]?.content).toContain('"passagens.pdf"');
		expect(errorCodeOf(await summarize(ana, empty.id))).toBe('nothing_to_summarize');
		expect(errorCodeOf(await summarize(ana, unread.id))).toBe('nothing_to_summarize');
	});

	it('answers 404 for an item of someone else, and says when no model is set up', async () => {
		const ana = await start(null);
		const bruno = await actions.signInPerson('bruno@example.com');
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');

		await actions.uploadFile(ana, trip.id, 'passagens.pdf', SAMPLE_FILES.pdf);

		expect((await summarize(bruno, trip.id)).statusCode).toBe(404);
		expect(errorCodeOf(await summarize(ana, trip.id))).toBe('assistant_unavailable');
	});
});
