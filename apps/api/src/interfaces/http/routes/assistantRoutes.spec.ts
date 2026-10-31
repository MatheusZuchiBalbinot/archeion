import { afterEach, describe, expect, it } from 'vitest';

import { API_PATHS, assistantReplySchema, MAX_ASSISTANT_MESSAGES, type AssistantReply } from '@archeion/shared';

import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';
import { createScriptedAssistant, SCRIPTED_REPLY, type ScriptedAssistant, type ScriptedToolCall } from '../../../test/scriptedAssistantModel';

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

		calls.push(
			{ tool: 'propose_rename', input: { nodeId: ana.rootFolderId, newName: 'Raiz', reason: 'x' } },
			{ tool: 'propose_move', input: { nodeIds: [parent.id], destinationId: child.id, reason: 'x' } },
			{ tool: 'propose_trash', input: { nodeIds: [brunosFile.id], reason: 'x' } },
			{ tool: 'propose_rename', input: { nodeId: pdf.id, newName: 'relatorio.exe', reason: 'x' } },
			{ tool: 'propose_move', input: { nodeIds: [pdf.id], destinationId: ana.rootFolderId, reason: 'x' } },
			{ tool: 'propose_trash', input: { nodeIds: 'tudo', reason: 'x' } },
		);

		const reply = await ask(ana);

		expect(reply.proposals).toEqual([]);
		expect(assistant?.toolResults().every((result) => result.startsWith('Not proposed:'))).toBe(true);
	});
});
