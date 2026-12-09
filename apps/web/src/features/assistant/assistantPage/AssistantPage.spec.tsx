import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import { API_PATHS, assistantProposalSchema, assistantTurnRequestSchema, fillPath } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import {
	ANA,
	errorResponse,
	eventStreamResponse,
	file,
	mockApi,
	okResponse,
	ROOT_FOLDER_ID,
	type MockRoutes,
} from '@/test/mockApi';
import { findRequest, HOME } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

const CONTRACT = file('01900000-0000-7000-8000-000000000020', ROOT_FOLDER_ID, 'contrato.pdf', 1536);
const MOVE = assistantProposalSchema.parse({
	kind: 'move',
	reason: 'Junto dos outros contratos',
	nodes: [{ id: CONTRACT.id, name: 'contrato.pdf', kind: 'file' }],
	destination: { id: HOME.id, name: 'Casa', isRoot: false },
});
const REPLY = {
	reply: 'Achei o **contrato.pdf** solto em Meus arquivos.',
	proposals: [MOVE],
	toolCalls: ['search_items', 'propose_move'],
};

function assistantRoutes(): MockRoutes {
	return {
		[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
		[`GET ${API_PATHS.assistantConversation}`]: () => okResponse({ entries: [] }),
		[`DELETE ${API_PATHS.assistantConversation}`]: () => ({ status: 204, body: null }),
		[`POST ${API_PATHS.assistantMessages}`]: () =>
			eventStreamResponse([
				{ type: 'tool', name: 'search_items' },
				{ type: 'text', delta: 'Achei' },
				{ type: 'reply', reply: REPLY },
			]),
		[`POST ${API_PATHS.nodesMove}`]: () => okResponse({ items: [{ ...CONTRACT, parentId: HOME.id }] }),
	};
}

describe('AssistantPage', () => {
	it('asks from a suggestion, shows the answer and what it looked at, and carries out a confirmed card', async () => {
		const api = mockApi(assistantRoutes());

		renderRoute(ROUTES.assistant);

		const user = userEvent.setup();
		const suggestion = i18n.t('assistant.suggestions.tidy');

		await user.click(await screen.findByRole('button', { name: suggestion }));

		const log = await screen.findByRole('log');

		expect(await within(log).findByText('contrato.pdf', { selector: 'strong' })).toBeDefined();
		expect(
			within(log).getByText(
				i18n.t('assistant.consulted', {
					tools: `${i18n.t('assistant.tools.search_items')} e ${i18n.t('assistant.tools.propose_move')}`,
				}),
			),
		).toBeDefined();

		const sent = assistantTurnRequestSchema.parse(findRequest(api, 'POST', API_PATHS.assistantMessages)?.body);

		expect(sent.message).toBe(suggestion);
		expect(sent.proposalOutcomes).toEqual([]);

		const card = within(log).getByRole('article', {
			name: i18n.t('assistant.proposals.move', { count: 1, destination: '“Casa”' }),
		});

		await user.click(within(card).getByRole('button', { name: i18n.t('assistant.proposals.confirm') }));

		expect(await within(card).findByText(i18n.t('assistant.proposals.done'))).toBeDefined();
		expect(findRequest(api, 'POST', API_PATHS.nodesMove)?.body).toEqual({ nodeIds: [CONTRACT.id], parentId: HOME.id });
		await expectNoAxeViolations();
	});

	it('adds to a collection and takes a folder back in time from their cards, through the usual endpoints', async () => {
		const collectionId = '01900000-0000-7000-8000-0000000000c1';
		const at = '2026-10-20T21:00:00.000Z';
		const addCard = assistantProposalSchema.parse({
			kind: 'addToCollection',
			reason: 'Da viagem',
			nodes: [{ id: CONTRACT.id, name: 'contrato.pdf', kind: 'file' }],
			collection: { id: collectionId, name: 'Viagem' },
		});
		const rewindCard = assistantProposalSchema.parse({
			kind: 'rewind',
			reason: 'Como estava',
			folder: { id: HOME.id, name: 'Casa', isRoot: false },
			at,
			itemIds: [
				'01900000-0000-7000-8000-0000000000e1',
				'01900000-0000-7000-8000-0000000000e2',
				'01900000-0000-7000-8000-0000000000e3',
			],
		});
		const itemPath = fillPath(API_PATHS.collectionItem, { collectionId, nodeId: CONTRACT.id });
		const rewindPath = fillPath(API_PATHS.folderRewind, { folderId: HOME.id });
		const collection = {
			id: collectionId,
			name: 'Viagem',
			description: null,
			coverId: null,
			itemCount: 1,
			createdAt: at,
			updatedAt: at,
		};
		const api = mockApi({
			...assistantRoutes(),
			[`POST ${API_PATHS.assistantMessages}`]: () =>
				eventStreamResponse([
					{ type: 'reply', reply: { reply: 'Pronto.', proposals: [addCard, rewindCard], toolCalls: [] } },
				]),
			[`PUT ${itemPath}`]: () => okResponse(collection),
			[`POST ${rewindPath}`]: () => ({ status: 202, body: { jobId: '01900000-0000-7000-8000-0000000000f1' } }),
			[`GET ${fillPath(API_PATHS.rewindJob, { jobId: '01900000-0000-7000-8000-0000000000f1' })}`]: () =>
				okResponse({ status: 'done', result: { versions: 1, restores: 1, removals: 1, skipped: 0 } }),
		});

		renderRoute(ROUTES.assistant);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('assistant.suggestions.tidy') }));

		const log = await screen.findByRole('log');
		const addArticle = await within(log).findByRole('article', {
			name: i18n.t('assistant.proposals.addToCollection', { count: 1, name: 'Viagem' }),
		});
		const [, rewindArticle] = within(log).getAllByRole('article');

		await user.click(within(addArticle).getByRole('button', { name: i18n.t('assistant.proposals.confirm') }));
		expect(await within(addArticle).findByText(i18n.t('assistant.proposals.done'))).toBeDefined();
		expect(findRequest(api, 'PUT', itemPath)).toBeDefined();

		if (rewindArticle === undefined) {
			throw new Error('No rewind card');
		}

		await user.click(within(rewindArticle).getByRole('button', { name: i18n.t('assistant.proposals.confirm') }));
		expect(await within(rewindArticle).findByText(i18n.t('assistant.proposals.done'))).toBeDefined();
		expect(findRequest(api, 'POST', rewindPath)?.body).toEqual({
			at,
			itemIds: rewindCard.kind === 'rewind' ? rewindCard.itemIds : [],
		});
	});

	it('says how many links stopped working once a card sent items to the trash', async () => {
		const trashCard = assistantProposalSchema.parse({
			kind: 'trash',
			reason: 'Já vencido',
			nodes: [{ id: CONTRACT.id, name: 'contrato.pdf', kind: 'file' }],
		});
		const trashed = { batchIds: ['01900000-0000-7000-8000-0000000000b1'], revokedLinkCount: 2 };

		mockApi({
			...assistantRoutes(),
			[`POST ${API_PATHS.assistantMessages}`]: () =>
				eventStreamResponse([{ type: 'reply', reply: { reply: 'Pronto.', proposals: [trashCard], toolCalls: [] } }]),
			[`POST ${API_PATHS.nodesTrash}`]: () => okResponse(trashed),
		});
		renderRoute(ROUTES.assistant);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('assistant.suggestions.tidy') }));

		const [card] = await within(await screen.findByRole('log')).findAllByRole('article');

		if (card === undefined) {
			throw new Error('No trash card');
		}

		await user.click(within(card).getByRole('button', { name: i18n.t('assistant.proposals.confirm') }));

		const done = `${i18n.t('assistant.proposals.done')} ${i18n.t('trash.toasts.linksEnded', { count: 2 })}`;

		expect(await within(card).findByText(done)).toBeDefined();
	});

	it('tells the model what became of its cards on the next turn, and starts over on request', async () => {
		const api = mockApi(assistantRoutes());

		renderRoute(ROUTES.assistant);

		const user = userEvent.setup();
		const input = await screen.findByRole('textbox', { name: i18n.t('assistant.inputLabel') });

		await user.type(input, 'Organize meus contratos{Enter}');
		await user.click(await screen.findByRole('button', { name: i18n.t('assistant.proposals.dismiss') }));
		await user.type(input, 'Obrigado{Enter}');

		await vi.waitFor(() =>
			expect(api.requests.filter((request) => request.path === API_PATHS.assistantMessages)).toHaveLength(2),
		);

		const second = assistantTurnRequestSchema.parse(
			api.requests.findLast((request) => request.path === API_PATHS.assistantMessages)?.body,
		);

		// The API keeps the conversation: only the new message goes, with what became of the last card.
		expect(second.message).toBe('Obrigado');
		expect(second.proposalOutcomes).toEqual([expect.stringContaining('dismissed by the person')]);

		await user.click(screen.getByRole('button', { name: i18n.t('assistant.startOver') }));

		expect(screen.queryByRole('log')).toBeNull();
		expect(screen.getByText(i18n.t('assistant.welcomeTitle'))).toBeDefined();
		await vi.waitFor(() => expect(findRequest(api, 'DELETE', API_PATHS.assistantConversation)).toBeDefined());
	});

	it('picks up the kept conversation when it opens, its earlier cards only to be read', async () => {
		const kept = [
			{ role: 'user', content: 'Organize meus contratos' },
			{ role: 'assistant', content: 'Achei um contrato solto.', proposals: [MOVE] },
		];

		mockApi({ ...assistantRoutes(), [`GET ${API_PATHS.assistantConversation}`]: () => okResponse({ entries: kept }) });
		renderRoute(ROUTES.assistant);

		const log = await screen.findByRole('log');
		const card = within(log).getByRole('article', {
			name: i18n.t('assistant.proposals.move', { count: 1, destination: '“Casa”' }),
		});

		expect(within(log).getByText('Organize meus contratos')).toBeDefined();
		expect(within(log).getByText('Achei um contrato solto.')).toBeDefined();
		expect(within(card).getByText(i18n.t('assistant.proposals.earlier'))).toBeDefined();
		expect(within(card).queryByRole('button', { name: i18n.t('assistant.proposals.confirm') })).toBeNull();
	});

	it('says why a turn ended without an answer when the stream reports it, and offers to ask again', async () => {
		mockApi({
			...assistantRoutes(),
			[`POST ${API_PATHS.assistantMessages}`]: () =>
				eventStreamResponse([
					{ type: 'error', error: { code: 'assistant_declined', message: 'The model declined this request' } },
				]),
		});
		renderRoute(ROUTES.assistant);

		const user = userEvent.setup();

		await user.type(await screen.findByRole('textbox', { name: i18n.t('assistant.inputLabel') }), 'Oi{Enter}');

		expect(await screen.findByText(i18n.t('assistant.errors.declined'))).toBeDefined();
		expect(screen.getByRole('button', { name: i18n.t('assistant.retry') })).toBeDefined();
	});

	it('says when the assistant is not set up on the server', async () => {
		mockApi({
			...assistantRoutes(),
			[`POST ${API_PATHS.assistantMessages}`]: () => errorResponse(503, 'assistant_unavailable'),
		});
		renderRoute(ROUTES.assistant);

		const user = userEvent.setup();

		await user.type(await screen.findByRole('textbox', { name: i18n.t('assistant.inputLabel') }), 'Oi{Enter}');

		const message = await screen.findByText(i18n.t('assistant.errors.unavailable'));

		expect(screen.getAllByRole('alert').some((alert) => alert.contains(message))).toBe(true);
		expect(screen.queryByRole('button', { name: i18n.t('assistant.retry') })).toBeNull();
	});

	it('says the assistant is off instead of offering a conversation that would fail', async () => {
		const api = mockApi({
			...assistantRoutes(),
			[`GET ${API_PATHS.me}`]: () => okResponse({ ...ANA, isAssistantAvailable: false }),
		});

		renderRoute(ROUTES.assistant);

		expect(await screen.findByText(i18n.t('assistant.unavailable.title'))).toBeDefined();
		expect(screen.queryByRole('textbox', { name: i18n.t('assistant.inputLabel') })).toBeNull();
		expect(screen.queryByRole('button', { name: i18n.t('assistant.suggestions.tidy') })).toBeNull();
		expect(findRequest(api, 'POST', API_PATHS.assistantMessages)).toBeUndefined();
	});

	it('says how much of today’s AI allowance is spent', async () => {
		const usage = {
			trashBytes: 0,
			trashFiles: 0,
			versionBytes: 0,
			usedBytes: 0,
			quotaBytes: 1000,
			itemCount: 0,
			itemLimit: 10,
			byContentType: [],
			aiRequestsToday: 7,
			aiRequestsPerDay: 100,
		};

		mockApi({ ...assistantRoutes(), [`GET ${API_PATHS.meUsage}`]: () => okResponse(usage) });
		renderRoute(ROUTES.assistant);

		expect(await screen.findByText(i18n.t('assistant.allowance', { used: 7, limit: 100 }))).toBeDefined();
	});

	it('warns near the end of the day’s AI requests, in words and not only in color', async () => {
		const usage = {
			trashBytes: 0,
			trashFiles: 0,
			versionBytes: 0,
			usedBytes: 0,
			quotaBytes: 1000,
			itemCount: 0,
			itemLimit: 10,
			byContentType: [],
			aiRequestsToday: 85,
			aiRequestsPerDay: 100,
		};

		mockApi({ ...assistantRoutes(), [`GET ${API_PATHS.meUsage}`]: () => okResponse(usage) });
		renderRoute(ROUTES.assistant);

		const status = await screen.findByText(new RegExp(i18n.t('assistant.allowanceNearlySpent', { count: 15 })));

		expect(status.textContent).toContain(i18n.t('assistant.allowance', { used: 85, limit: 100 }));
	});
});
