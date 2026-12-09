import type { LightMyRequestResponse } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	API_PATHS,
	assistantConversationSchema,
	assistantStreamEventSchema,
	collectionSchema,
	fillPath,
	MAX_AI_REQUESTS_PER_DAY,
	MAX_AI_TOKENS_PER_DAY,
	MAX_ASSISTANT_MESSAGE_LENGTH,
	MAX_ASSISTANT_TURNS,
	type AssistantReply,
	type AssistantStreamEvent,
} from '@archeion/shared';

import type { AssistantModel } from '../../../application/ai/assistantModel';
import { AI_BUDGET_PER_DAY } from '../../../constants/archeion';
import { createApiActions, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';
import {
	createEndingAssistant,
	createFailingAssistant,
	createScriptedAssistant,
	FAILED_TURN_TOKENS,
	SCRIPTED_REPLY,
	SCRIPTED_TOKENS,
	type ScriptedAssistant,
	type ScriptedToolCall,
} from '../../../test/scriptedAssistantModel';

const ONE_MINUTE_MS = 60_000;
const QUESTION = 'Organize meus contratos';

// The events of a turn, as the page reads them off the stream.
function eventsOf(response: LightMyRequestResponse): ReadonlyArray<AssistantStreamEvent> {
	return response.body
		.split('\n\n')
		.filter((chunk) => chunk.startsWith('data: '))
		.map((chunk) => assistantStreamEventSchema.parse(JSON.parse(chunk.slice('data: '.length))));
}

// The code of the error that ended a turn: the stream had begun, so it is its last event.
function turnErrorOf(response: LightMyRequestResponse): string | null {
	const last = eventsOf(response).at(-1);

	return last?.type === 'error' ? last.error.code : null;
}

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

	async function ask(person: Person, message: string = QUESTION): Promise<AssistantReply> {
		const response = await actions.send(person, 'POST', API_PATHS.assistantMessages, {
			message,
			timeZone: 'America/Sao_Paulo',
		});
		const last = eventsOf(response).at(-1);

		expect(response.statusCode).toBe(200);
		expect(response.headers['content-type']).toContain('text/event-stream');

		if (last?.type !== 'reply') {
			throw new Error(`The turn ended without a reply: ${JSON.stringify(last)}`);
		}

		return last.reply;
	}

	async function readConversation(person: Person): Promise<ReadonlyArray<unknown>> {
		const response = await actions.send(person, 'GET', API_PATHS.assistantConversation);

		return assistantConversationSchema.parse(response.json()).entries;
	}

	it('says it is not set up when the server has no model', async () => {
		const { ana } = await startWith(null);
		const response = await actions.send(ana, 'POST', API_PATHS.assistantMessages, { message: QUESTION });

		expect(turnErrorOf(response)).toBe('assistant_unavailable');
	});

	it('says when the provider fails, and counts the request all the same', async () => {
		testApp = await buildTestApp({}, createFailingAssistant());
		actions = createApiActions(testApp);

		const ana = await actions.signInPerson('ana@example.com');
		const response = await actions.send(ana, 'POST', API_PATHS.assistantMessages, {
			message: QUESTION,
			timeZone: 'UTC',
		});
		const usage = await testApp.database.pool.query(
			'select requests, input_tokens::int as input, output_tokens::int as output from ai_usage',
		);

		expect(turnErrorOf(response)).toBe('assistant_failed');
		expect(usage.rows).toEqual([
			{ requests: 1, input: FAILED_TURN_TOKENS.inputTokens, output: FAILED_TURN_TOKENS.outputTokens },
		]);
		expect(testApp.readLogs().filter((line) => line['event'] === 'ai_request_failed')).toMatchObject([
			{ code: 'assistant_failed' },
		]);
	});

	// The provider was paid either way: the request and its tokens count, as a failure does.
	it('tells a declined turn apart from a failed one, and an answer cut off is a failure', async () => {
		testApp = await buildTestApp({}, createEndingAssistant('declined'));
		actions = createApiActions(testApp);

		const ana = await actions.signInPerson('ana@example.com');
		const declined = await actions.send(ana, 'POST', API_PATHS.assistantMessages, {
			message: QUESTION,
			timeZone: 'UTC',
		});
		const usage = await testApp.database.pool.query('select requests, input_tokens::int as input from ai_usage');

		expect(turnErrorOf(declined)).toBe('assistant_declined');
		expect(usage.rows).toEqual([{ requests: 1, input: SCRIPTED_TOKENS.inputTokens }]);
		expect(testApp.readLogs().filter((line) => line['event'] === 'ai_request_failed')).toMatchObject([
			{ code: 'assistant_declined' },
		]);

		await testApp.close();
		testApp = await buildTestApp({}, createEndingAssistant('cutOff'));
		actions = createApiActions(testApp);

		const bruno = await actions.signInPerson('bruno@example.com');
		const cutOff = await actions.send(bruno, 'POST', API_PATHS.assistantMessages, {
			message: QUESTION,
			timeZone: 'UTC',
		});

		expect(turnErrorOf(cutOff)).toBe('assistant_failed');
	});

	it('stops at the tokens a day allows, even with requests left', async () => {
		const { ana, assistant } = await startWith([]);
		const spentDay = 'insert into ai_usage (owner_id, day, requests, input_tokens) values ($1, current_date, 1, $2)';

		await testApp.database.pool.query(spentDay, [ana.id, MAX_AI_TOKENS_PER_DAY]);

		const response = await actions.send(ana, 'POST', API_PATHS.assistantMessages, {
			message: QUESTION,
			timeZone: 'UTC',
		});

		expect(turnErrorOf(response)).toBe('ai_quota_reached');
		expect(assistant?.callCount()).toBe(0);
	});

	it('turns off for everyone once the service spent what a day allows, without counting on anyone', async () => {
		const { ana, assistant } = await startWith([]);
		const spentBudget = "insert into ai_daily_totals (day, requests) values ((now() at time zone 'utc')::date, $1)";

		await testApp.database.pool.query(spentBudget, [AI_BUDGET_PER_DAY.maxRequests]);

		const response = await actions.send(ana, 'POST', API_PATHS.assistantMessages, {
			message: QUESTION,
			timeZone: 'UTC',
		});
		const usage = await testApp.database.pool.query('select requests from ai_usage');

		expect(turnErrorOf(response)).toBe('assistant_unavailable');
		expect(assistant?.callCount()).toBe(0);
		expect(usage.rows).toEqual([]);
		expect(testApp.readLogs().some((line) => String(line['msg']).includes('model budget'))).toBe(true);
	});

	it("counts each request on the service's day too", async () => {
		const { ana } = await startWith([]);

		await actions.send(ana, 'POST', API_PATHS.assistantMessages, { message: QUESTION, timeZone: 'UTC' });

		const totals = await testApp.database.pool.query('select requests from ai_daily_totals');

		expect(totals.rows).toEqual([{ requests: 1 }]);
	});

	it('stops at the requests a day allows', async () => {
		const { ana, assistant } = await startWith([]);

		await testApp.database.pool.query('insert into ai_usage (owner_id, day, requests) values ($1, current_date, $2)', [
			ana.id,
			MAX_AI_REQUESTS_PER_DAY,
		]);

		const response = await actions.send(ana, 'POST', API_PATHS.assistantMessages, {
			message: QUESTION,
			timeZone: 'UTC',
		});

		expect(turnErrorOf(response)).toBe('ai_quota_reached');
		expect(assistant?.callCount()).toBe(0);
	});

	// Before the stream begins: a request that fails its schema is an error like any other route's.
	it('refuses an empty message, or one too long, before the turn starts', async () => {
		const { ana, assistant } = await startWith([]);
		const empty = { message: '   ' };
		const tooLong = { message: 'a'.repeat(MAX_ASSISTANT_MESSAGE_LENGTH + 1) };

		expect((await actions.send(ana, 'POST', API_PATHS.assistantMessages, empty)).statusCode).toBe(400);
		expect((await actions.send(ana, 'POST', API_PATHS.assistantMessages, tooLong)).statusCode).toBe(400);
		expect(assistant?.callCount()).toBe(0);
	});

	it('streams each tool and the words as they come, then the reply', async () => {
		const { ana } = await startWith([{ tool: 'search_items', input: { query: 'contrato', type: 'any' } }]);
		const response = await actions.send(ana, 'POST', API_PATHS.assistantMessages, {
			message: QUESTION,
			timeZone: 'UTC',
		});

		expect(eventsOf(response)).toEqual([
			{ type: 'tool', name: 'search_items' },
			{ type: 'text', delta: SCRIPTED_REPLY.slice(0, 2) },
			{ type: 'text', delta: SCRIPTED_REPLY.slice(2) },
			{ type: 'reply', reply: { reply: SCRIPTED_REPLY, proposals: [], toolCalls: ['search_items'] } },
		]);
	});

	// The edge ends a response that sends nothing for half a minute: a quiet turn still sends a comment.
	it('keeps a quiet turn’s stream open with a comment every few seconds', async () => {
		const { promise: answered, resolve: answer } = Promise.withResolvers<void>();
		const slowModel: AssistantModel = {
			isAvailable: true,
			async converse(request) {
				await answered;

				return {
					text: SCRIPTED_REPLY,
					ending: 'answered',
					toolCalls: [],
					tokens: SCRIPTED_TOKENS,
					transcript: request.transcript ?? [],
				};
			},
		};

		testApp = await buildTestApp({}, slowModel);
		actions = createApiActions(testApp);

		const ana = await actions.signInPerson('ana@example.com');

		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });

		try {
			const turn = actions.send(ana, 'POST', API_PATHS.assistantMessages, { message: QUESTION, timeZone: 'UTC' });

			await vi.waitFor(() => expect(vi.getTimerCount()).toBe(1));
			vi.advanceTimersByTime(15_000);
			answer();

			const response = await turn;

			expect(response.body.indexOf(': keep-alive')).toBeLessThan(response.body.indexOf('"type":"reply"'));
			expect(response.body.startsWith(': keep-alive')).toBe(true);
		} finally {
			vi.useRealTimers();
		}
	});

	it('keeps the conversation: the next turn continues it, a reload reads it back, and it can start over', async () => {
		const { ana, assistant } = await startWith([]);

		await ask(ana, 'Onde está o contrato?');
		await ask(ana, 'E o de 2025?');

		expect(assistant?.lastRequest()?.messages).toEqual([{ role: 'user', content: 'E o de 2025?' }]);
		expect(assistant?.lastRequest()?.transcript).toEqual([
			{ role: 'user', content: 'Onde está o contrato?' },
			{ role: 'assistant', content: SCRIPTED_REPLY },
		]);
		expect(await readConversation(ana)).toEqual([
			{ role: 'user', content: 'Onde está o contrato?' },
			{ role: 'assistant', content: SCRIPTED_REPLY, proposals: [] },
			{ role: 'user', content: 'E o de 2025?' },
			{ role: 'assistant', content: SCRIPTED_REPLY, proposals: [] },
		]);

		expect((await actions.send(ana, 'DELETE', API_PATHS.assistantConversation)).statusCode).toBe(204);
		expect(await readConversation(ana)).toEqual([]);
	});

	it('tells the model what became of the last cards with the next message, and keeps only the message', async () => {
		const { ana, assistant } = await startWith([]);
		const outcomes = ['[Card: create folder "Notas" in My files: confirmed and done]'];

		await actions.send(ana, 'POST', API_PATHS.assistantMessages, {
			message: 'E agora?',
			proposalOutcomes: outcomes,
			timeZone: 'UTC',
		});

		expect(assistant?.lastRequest()?.messages).toEqual([{ role: 'user', content: `${outcomes[0] ?? ''}\n\nE agora?` }]);
		expect(await readConversation(ana)).toEqual([
			{ role: 'user', content: 'E agora?' },
			{ role: 'assistant', content: SCRIPTED_REPLY, proposals: [] },
		]);
	});

	it('keeps each person’s conversation to them', async () => {
		const { ana } = await startWith([]);
		const bruno = await actions.signInPerson('bruno@example.com');

		await ask(ana);

		expect(await readConversation(bruno)).toEqual([]);
	});

	// Two turns at once would each leave out the other's: the second waits for the first.
	it('runs one turn of a conversation at a time', async () => {
		const { ana, assistant } = await startWith([]);

		await ask(ana);
		await testApp.database.pool.query('update assistant_conversations set turn_started_at = now()');

		const second = await actions.send(ana, 'POST', API_PATHS.assistantMessages, { message: QUESTION, timeZone: 'UTC' });

		expect(turnErrorOf(second)).toBe('assistant_busy');
		expect(assistant?.callCount()).toBe(1);
	});

	it('leaves the conversation as it was after a turn that failed, free for the next', async () => {
		testApp = await buildTestApp({}, createFailingAssistant());
		actions = createApiActions(testApp);

		const ana = await actions.signInPerson('ana@example.com');
		const failed = await actions.send(ana, 'POST', API_PATHS.assistantMessages, { message: QUESTION, timeZone: 'UTC' });
		const again = await actions.send(ana, 'POST', API_PATHS.assistantMessages, { message: QUESTION, timeZone: 'UTC' });

		expect(turnErrorOf(failed)).toBe('assistant_failed');
		expect(turnErrorOf(again)).toBe('assistant_failed');
		expect(await readConversation(ana)).toEqual([]);
	});

	it('says when the conversation holds as many turns as it may', async () => {
		const { ana, assistant } = await startWith([]);
		const fullEntries = Array.from({ length: MAX_ASSISTANT_TURNS }, () => [
			{ role: 'user', content: 'Oi' },
			{ role: 'assistant', content: 'Olá', proposals: [] },
		]).flat();

		await ask(ana);
		await testApp.database.pool.query('update assistant_conversations set entries = $1', [JSON.stringify(fullEntries)]);

		const response = await actions.send(ana, 'POST', API_PATHS.assistantMessages, {
			message: QUESTION,
			timeZone: 'UTC',
		});

		expect(turnErrorOf(response)).toBe('assistant_conversation_full');
		expect(assistant?.callCount()).toBe(1);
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
		// The clock changes every turn: it rides after the person's message, never in the cached prompt.
		expect(assistant?.lastRequest()?.systemPrompt).not.toContain('America/Sao_Paulo');
		expect(assistant?.lastRequest()?.turnContext).toContain('America/Sao_Paulo');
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
		const trip = collectionSchema.parse(
			(await actions.send(ana, 'POST', API_PATHS.collections, { name: 'Viagem' })).json(),
		);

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
		const trip = collectionSchema.parse(
			(await actions.send(ana, 'POST', API_PATHS.collections, { name: 'Viagem' })).json(),
		);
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
