import { afterEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	assistantReplySchema,
	collectionSchema,
	fillPath,
	MAX_AI_REQUESTS_PER_DAY,
	MAX_AI_TOKENS_PER_DAY,
	MAX_ASSISTANT_MESSAGES,
	type AssistantReply,
} from '@archeion/shared';

import { AI_BUDGET_PER_DAY } from '../../../constants/archeion';
import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';
import {
	createFailingAssistant,
	createScriptedAssistant,
	FAILED_TURN_TOKENS,
	SCRIPTED_REPLY,
	type ScriptedAssistant,
	type ScriptedToolCall,
} from '../../../test/scriptedAssistantModel';

const ONE_MINUTE_MS = 60_000;
const QUESTION = [{ role: 'user', content: 'Organize meus contratos' }] as const;

describe('assistant', () => {
	let testApp: TestApp;
	let actions: ApiActions;

	afterEach(async () => {
		await testApp.close();
	});

	async function startWith(
		calls: ReadonlyArray<ScriptedToolCall> | null,
	): Promise<{ readonly ana: Person; readonly assistant: ScriptedAssistant | null }> {
		const assistant = calls === null ? null : createScriptedAssistant(calls);

		testApp = await buildTestApp({}, assistant?.model);
		actions = createApiActions(testApp);

		return { ana: await actions.signInPerson('ana@example.com'), assistant };
	}

	async function ask(person: Person): Promise<AssistantReply> {
		const response = await actions.send(person, 'POST', API_PATHS.assistantMessages, { messages: QUESTION, timeZone: 'America/Sao_Paulo' });

		expect(response.statusCode).toBe(200);

		return assistantReplySchema.parse(response.json());
	}

	it('says it is not set up when the server has no model', async () => {
		const { ana } = await startWith(null);
		const response = await actions.send(ana, 'POST', API_PATHS.assistantMessages, { messages: QUESTION });

		expect(response.statusCode).toBe(503);
		expect(errorCodeOf(response)).toBe('assistant_unavailable');
	});

	it('says when the provider fails, and counts the request all the same', async () => {
		testApp = await buildTestApp({}, createFailingAssistant());
		actions = createApiActions(testApp);

		const ana = await actions.signInPerson('ana@example.com');
		const response = await actions.send(ana, 'POST', API_PATHS.assistantMessages, { messages: QUESTION, timeZone: 'UTC' });
		const usage = await testApp.database.pool.query('select requests, input_tokens::int as input, output_tokens::int as output from ai_usage');

		expect(response.statusCode).toBe(502);
		expect(errorCodeOf(response)).toBe('assistant_failed');
		expect(usage.rows).toEqual([{ requests: 1, input: FAILED_TURN_TOKENS.inputTokens, output: FAILED_TURN_TOKENS.outputTokens }]);
		expect(testApp.readLogs().filter((line) => line['event'] === 'ai_request_failed')).toMatchObject([{ code: 'assistant_failed' }]);
	});

	it('stops at the tokens a day allows, even with requests left', async () => {
		const { ana, assistant } = await startWith([]);
		const spentDay = 'insert into ai_usage (owner_id, day, requests, input_tokens) values ($1, current_date, 1, $2)';

		await testApp.database.pool.query(spentDay, [ana.id, MAX_AI_TOKENS_PER_DAY]);

		const response = await actions.send(ana, 'POST', API_PATHS.assistantMessages, { messages: QUESTION, timeZone: 'UTC' });

		expect(errorCodeOf(response)).toBe('ai_quota_reached');
		expect(assistant?.callCount()).toBe(0);
	});

	it('turns off for everyone once the service spent what a day allows, without counting on anyone', async () => {
		const { ana, assistant } = await startWith([]);
		const spentBudget = "insert into ai_daily_totals (day, requests) values ((now() at time zone 'utc')::date, $1)";

		await testApp.database.pool.query(spentBudget, [AI_BUDGET_PER_DAY.maxRequests]);

		const response = await actions.send(ana, 'POST', API_PATHS.assistantMessages, { messages: QUESTION, timeZone: 'UTC' });
		const usage = await testApp.database.pool.query('select requests from ai_usage');

		expect(response.statusCode).toBe(503);
		expect(errorCodeOf(response)).toBe('assistant_unavailable');
		expect(assistant?.callCount()).toBe(0);
		expect(usage.rows).toEqual([]);
		expect(testApp.readLogs().some((line) => String(line['msg']).includes('model budget'))).toBe(true);
	});

	it("counts each request on the service's day too", async () => {
		const { ana } = await startWith([]);

		await actions.send(ana, 'POST', API_PATHS.assistantMessages, { messages: QUESTION, timeZone: 'UTC' });

		const totals = await testApp.database.pool.query('select requests from ai_daily_totals');

		expect(totals.rows).toEqual([{ requests: 1 }]);
	});

	it('stops at the requests a day allows', async () => {
		const { ana, assistant } = await startWith([]);

		await testApp.database.pool.query('insert into ai_usage (owner_id, day, requests) values ($1, current_date, $2)', [
			ana.id,
			MAX_AI_REQUESTS_PER_DAY,
		]);

		const response = await actions.send(ana, 'POST', API_PATHS.assistantMessages, { messages: QUESTION, timeZone: 'UTC' });

		expect(response.statusCode).toBe(429);
		expect(errorCodeOf(response)).toBe('ai_quota_reached');
		expect(assistant?.callCount()).toBe(0);
	});

	it('refuses a conversation that does not end with the person, or that is too long', async () => {
		const { ana } = await startWith([]);
		const endsWithAssistant = { messages: [...QUESTION, { role: 'assistant', content: 'Claro.' }] };
		const tooLong = { messages: Array.from({ length: MAX_ASSISTANT_MESSAGES + 1 }, () => QUESTION[0]) };

		expect((await actions.send(ana, 'POST', API_PATHS.assistantMessages, endsWithAssistant)).statusCode).toBe(400);
		expect((await actions.send(ana, 'POST', API_PATHS.assistantMessages, tooLong)).statusCode).toBe(400);
	});

	it('reads only the person’s drive, and tells the model the root and the clock', async () => {
		const calls = [{ tool: 'search_items', input: { query: 'contrato', type: 'any' } }];
		const { ana, assistant } = await startWith(calls);
		const bruno = await actions.signInPerson('bruno@example.com');

		await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', SAMPLE_FILES.pdf);
		await actions.uploadFile(bruno, bruno.rootFolderId, 'contrato do bruno.pdf', SAMPLE_FILES.pdf);

		const reply = await ask(ana);
		const [searchResult] = assistant?.toolResults() ?? [];

		expect(reply).toEqual({ reply: SCRIPTED_REPLY, proposals: [], toolCalls: ['search_items'] });
		expect(searchResult).toContain('"contrato.pdf"');
		expect(searchResult).not.toContain('bruno');
		expect(assistant?.lastRequest()?.systemPrompt).toContain(ana.rootFolderId);
		expect(assistant?.lastRequest()?.systemPrompt).toContain('America/Sao_Paulo');
	});

	it('proposes changes that would work, and changes nothing on the drive', async () => {
		const calls: ScriptedToolCall[] = [];
		const { ana } = await startWith(calls);
		const contracts = await actions.createFolder(ana, ana.rootFolderId, 'Contratos');
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', SAMPLE_FILES.pdf);

		calls.push(
			{ tool: 'propose_create_folder', input: { parentId: contracts.id, name: '2026', reason: 'Por ano' } },
			{ tool: 'propose_rename', input: { nodeId: file.id, newName: 'contrato de aluguel.pdf', reason: 'Mais claro' } },
			{ tool: 'propose_move', input: { nodeIds: [file.id], destinationId: contracts.id, reason: 'Junto dos outros' } },
			{ tool: 'propose_trash', input: { nodeIds: [file.id], reason: 'Duplicado' } },
		);

		const reply = await ask(ana);

		expect(reply.proposals.map((proposal) => proposal.kind)).toEqual(['createFolder', 'rename', 'move', 'trash']);
		expect(reply.proposals[2]).toEqual({
			kind: 'move',
			reason: 'Junto dos outros',
			nodes: [{ id: file.id, name: 'contrato.pdf', kind: 'file' }],
			destination: { id: contracts.id, name: 'Contratos', isRoot: false },
		});
		expect(await actions.listNames(ana, ana.rootFolderId)).toEqual(['folder:Contratos', 'file:contrato.pdf']);
		expect(await actions.listNames(ana, contracts.id)).toEqual([]);
	});

	it('records nothing for a change that would not work, and tells the model why', async () => {
		const calls: ScriptedToolCall[] = [];
		const { ana, assistant } = await startWith(calls);
		const bruno = await actions.signInPerson('bruno@example.com');
		const parent = await actions.createFolder(ana, ana.rootFolderId, 'Pai');
		const child = await actions.createFolder(ana, parent.id, 'Filho');
		const pdf = await actions.uploadFile(ana, ana.rootFolderId, 'relatorio.pdf', SAMPLE_FILES.pdf);
		const brunosFile = await actions.uploadFile(bruno, bruno.rootFolderId, 'dele.pdf', SAMPLE_FILES.pdf);
		const sameName = await actions.uploadFile(ana, child.id, 'RELATORIO.pdf', SAMPLE_FILES.pdf);
		const trip = collectionSchema.parse((await actions.send(ana, 'POST', API_PATHS.collections, { name: 'Viagem' })).json());

		await actions.send(ana, 'PUT', fillPath(API_PATHS.collectionItem, { collectionId: trip.id, nodeId: pdf.id }));

		calls.push(
			{ tool: 'propose_rename', input: { nodeId: ana.rootFolderId, newName: 'Raiz', reason: 'x' } },
			{ tool: 'propose_move', input: { nodeIds: [parent.id], destinationId: child.id, reason: 'x' } },
			{ tool: 'propose_trash', input: { nodeIds: [brunosFile.id], reason: 'x' } },
			{ tool: 'propose_rename', input: { nodeId: pdf.id, newName: 'relatorio.exe', reason: 'x' } },
			{ tool: 'propose_move', input: { nodeIds: [pdf.id], destinationId: ana.rootFolderId, reason: 'x' } },
			{ tool: 'propose_trash', input: { nodeIds: 'tudo', reason: 'x' } },
			// Names already taken there, case aside: the confirmation would fail.
			{ tool: 'propose_create_folder', input: { parentId: ana.rootFolderId, name: 'pai', reason: 'x' } },
			{ tool: 'propose_move', input: { nodeIds: [pdf.id], destinationId: child.id, reason: 'x' } },
			{ tool: 'propose_rename', input: { nodeId: sameName.id, newName: 'Filho', reason: 'x' } },
			// Already in the collection: nothing would change.
			{ tool: 'propose_add_to_collection', input: { nodeIds: [pdf.id], collectionId: trip.id, reason: 'x' } },
		);

		const reply = await ask(ana);

		expect(reply.proposals).toEqual([]);
		expect(assistant?.toolResults().every((result) => result.startsWith('Not proposed:'))).toBe(true);
	});

	it('reads the collections, the documents and the notifications, and proposes gathering and going back in time', async () => {
		const calls: ScriptedToolCall[] = [];
		const { ana, assistant } = await startWith(calls);
		const before = new Date(Date.now() - ONE_MINUTE_MS).toISOString();
		const trip = collectionSchema.parse((await actions.send(ana, 'POST', API_PATHS.collections, { name: 'Viagem' })).json());
		const photos = await actions.createFolder(ana, ana.rootFolderId, 'Fotos');
		const beach = await actions.uploadFile(ana, photos.id, 'praia.png', SAMPLE_FILES.png);
		const future = new Date(Date.now() + ONE_MINUTE_MS).toISOString();

		calls.push(
			{ tool: 'list_collections', input: {} },
			{ tool: 'list_documents', input: { kind: 'any', month: 'any', minAmount: 0 } },
			{ tool: 'list_notifications', input: {} },
			{ tool: 'propose_add_to_collection', input: { nodeIds: [beach.id], collectionId: trip.id, reason: 'Da viagem' } },
			{ tool: 'propose_rewind', input: { folderId: photos.id, at: before, reason: 'Como estava' } },
			{ tool: 'propose_rewind', input: { folderId: photos.id, at: future, reason: 'x' } },
		);

		const reply = await ask(ana);
		const results = assistant?.toolResults() ?? [];

		expect(results[0]).toContain('"Viagem"');
		expect(results[1]).toBe('No document with its fields read matches.');
		expect(results[2]).toBe('Nothing to tell.');
		expect(results[5]).toMatch(/^Not proposed:/);
		expect(reply.proposals).toEqual([
			{
				kind: 'addToCollection',
				reason: 'Da viagem',
				nodes: [{ id: beach.id, name: 'praia.png', kind: 'file' }],
				collection: { id: trip.id, name: 'Viagem' },
			},
			{
				kind: 'rewind',
				reason: 'Como estava',
				folder: { id: photos.id, name: 'Fotos', isRoot: false },
				at: new Date(before).toISOString(),
				itemIds: [beach.id],
			},
		]);
		expect(await actions.listNames(ana, photos.id)).toEqual(['file:praia.png']);
	});
});
