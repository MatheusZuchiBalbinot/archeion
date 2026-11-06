import { afterEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillPath, keptSummaryResponseSchema, MAX_AI_REQUESTS_PER_DAY, summaryResponseSchema } from '@archeion/shared';

import { buildWorkerTasks, type WorkerTasks } from '../../../composition/workerTasks';
import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, QUIET_FAILURE_LOG, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';
import { createScriptedAssistant, SCRIPTED_REPLY, SCRIPTED_TOKENS, type ScriptedAssistant } from '../../../test/scriptedAssistantModel';

describe('summaries', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let tasks: WorkerTasks;

	afterEach(async () => {
		await testApp.close();
	});

	async function start(assistant: ScriptedAssistant | null): Promise<Person> {
		testApp = await buildTestApp({}, assistant?.model);
		actions = createApiActions(testApp);
		tasks = buildWorkerTasks({
			pool: testApp.database.pool,
			storage: testApp.storage.storage,
			contentSigner: testApp.storage.signer,
			failureLog: QUIET_FAILURE_LOG,
		});

		return actions.signInPerson('ana@example.com');
	}

	function summarize(person: Person, nodeId: string): ReturnType<ApiActions['send']> {
		return actions.send(person, 'POST', fillPath(API_PATHS.nodeSummary, { nodeId }), { language: 'pt-BR' });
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

	it('keeps a file’s summary for its content: asked again, it comes back without the model', async () => {
		const assistant = createScriptedAssistant([]);
		const ana = await start(assistant);
		const bills = await actions.uploadFile(ana, ana.rootFolderId, 'contas.csv', SAMPLE_FILES.text);

		await tasks.indexUnreadContents();
		await summarize(ana, bills.id);

		const again = await summarize(ana, bills.id);

		expect(summaryResponseSchema.parse(again.json())).toEqual({ summary: SCRIPTED_REPLY });
		expect(assistant.callCount()).toBe(1);

		// Kept for other content (an older version), it is summed up again.
		await testApp.database.pool.query('update file_summaries set storage_key = gen_random_uuid()');
		await summarize(ana, bills.id);

		expect(assistant.callCount()).toBe(2);
	});

	it('reads the kept summary without the model, and only the person’s own', async () => {
		const assistant = createScriptedAssistant([]);
		const ana = await start(assistant);
		const bruno = await actions.signInPerson('bruno@example.com');
		const bills = await actions.uploadFile(ana, ana.rootFolderId, 'contas.csv', SAMPLE_FILES.text);
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');

		function readKept(person: Person, nodeId: string): ReturnType<ApiActions['send']> {
			return actions.send(person, 'GET', `${fillPath(API_PATHS.nodeSummary, { nodeId })}?language=pt-BR`);
		}

		await tasks.indexUnreadContents();

		expect(keptSummaryResponseSchema.parse((await readKept(ana, bills.id)).json())).toEqual({ summary: null });

		await summarize(ana, bills.id);

		expect(keptSummaryResponseSchema.parse((await readKept(ana, bills.id)).json())).toEqual({ summary: SCRIPTED_REPLY });
		expect(keptSummaryResponseSchema.parse((await readKept(ana, trip.id)).json())).toEqual({ summary: null });
		expect((await readKept(bruno, bills.id)).statusCode).toBe(404);
		expect(assistant.callCount()).toBe(1);
	});

	it('keeps what each request cost, and stops at the requests a day allows', async () => {
		const assistant = createScriptedAssistant([]);
		const ana = await start(assistant);
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');

		await actions.uploadFile(ana, trip.id, 'passagens.pdf', SAMPLE_FILES.pdf);
		await summarize(ana, trip.id);

		const usage = await testApp.database.pool.query('select requests, input_tokens::int as input, output_tokens::int as output from ai_usage');

		expect(usage.rows).toEqual([{ requests: 1, input: SCRIPTED_TOKENS.inputTokens, output: SCRIPTED_TOKENS.outputTokens }]);

		await testApp.database.pool.query('update ai_usage set requests = $1', [MAX_AI_REQUESTS_PER_DAY]);

		const refused = await summarize(ana, trip.id);

		expect(refused.statusCode).toBe(429);
		expect(errorCodeOf(refused)).toBe('ai_quota_reached');
		expect(assistant.callCount()).toBe(1);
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
		expect(errorCodeOf(await summarize(ana, empty.id))).toBe('nothing_to_read');
		expect(errorCodeOf(await summarize(ana, unread.id))).toBe('nothing_to_read');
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
