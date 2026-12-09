import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import { API_PATHS, fillPath, nodeIdSchema } from '@archeion/shared';

import { ANA, errorResponse, mockApi, okResponse, type MockRoutes } from '@/test/mockApi';
import { findRequest } from '@/test/mockDrive';

import NodeSummary from './NodeSummary';

const FILE_ID = nodeIdSchema.parse('01900000-0000-7000-8000-000000000071');
const SUMMARY_PATH = fillPath(API_PATHS.nodeSummary, { nodeId: FILE_ID });
const KEPT_SUMMARY = 'Contrato de aluguel até 2028.';

function routesWith(routes: MockRoutes, isAssistantAvailable = true): MockRoutes {
	return {
		[`GET ${API_PATHS.me}`]: () => okResponse({ ...ANA, isAssistantAvailable }),
		[`GET ${SUMMARY_PATH}`]: () => okResponse({ summary: null }),
		...routes,
	};
}

function renderSummary(): void {
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

	render(
		<QueryClientProvider client={queryClient}>
			<NodeSummary nodeId={FILE_ID} />
		</QueryClientProvider>,
	);
}

describe('NodeSummary', () => {
	it('asks for a summary in the person’s language only when asked, and shows it as text, line by line', async () => {
		const api = mockApi(
			routesWith({
				[`POST ${SUMMARY_PATH}`]: () => okResponse({ summary: '- Contas de outubro\n- <b>luz</b> e água' }),
			}),
		);

		renderSummary();

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('details.summary.start') }));

		expect(await screen.findByText(/Contas de outubro/)).toBeDefined();
		// Markup in the model's words stays words.
		expect(screen.getByText(/<b>luz<\/b> e água/)).toBeDefined();
		expect(findRequest(api, 'POST', SUMMARY_PATH)?.body).toEqual({ language: 'pt-BR' });
		expect(screen.getByRole('button', { name: i18n.t('details.summary.again') })).toBeDefined();
	});

	it('says when there is nothing to summarize yet', async () => {
		mockApi(routesWith({ [`POST ${SUMMARY_PATH}`]: () => errorResponse(409, 'nothing_to_read') }));

		renderSummary();

		await userEvent.setup().click(await screen.findByRole('button', { name: i18n.t('details.summary.start') }));

		expect((await screen.findByRole('alert')).textContent).toBe(i18n.t('details.summary.nothing'));
	});

	it('says when the requests of the day have run out', async () => {
		mockApi(routesWith({ [`POST ${SUMMARY_PATH}`]: () => errorResponse(429, 'ai_quota_reached') }));

		renderSummary();

		await userEvent.setup().click(await screen.findByRole('button', { name: i18n.t('details.summary.start') }));

		expect((await screen.findByRole('alert')).textContent).toBe(i18n.t('assistant.errors.quotaReached'));
	});

	it('shows the summary kept for the content at once, without asking the model', async () => {
		const api = mockApi(routesWith({ [`GET ${SUMMARY_PATH}`]: () => okResponse({ summary: KEPT_SUMMARY }) }));

		renderSummary();

		expect(await screen.findByText(KEPT_SUMMARY)).toBeDefined();
		expect(await screen.findByRole('button', { name: i18n.t('details.summary.again') })).toBeDefined();
		expect(findRequest(api, 'GET', SUMMARY_PATH)?.query.get('language')).toBe('pt-BR');
		expect(findRequest(api, 'POST', SUMMARY_PATH)).toBeUndefined();
	});

	it('without a model, shows a kept summary with no way to ask for another', async () => {
		mockApi(routesWith({ [`GET ${SUMMARY_PATH}`]: () => okResponse({ summary: KEPT_SUMMARY }) }, false));

		renderSummary();

		expect(await screen.findByText(KEPT_SUMMARY)).toBeDefined();
		expect(screen.queryByRole('button')).toBeNull();
	});

	it('without a model and with nothing kept, shows nothing at all', async () => {
		const api = mockApi(routesWith({}, false));

		renderSummary();

		await vi.waitFor(() => expect(findRequest(api, 'GET', SUMMARY_PATH)).toBeDefined());
		expect(screen.queryByRole('heading', { name: i18n.t('details.summary.title') })).toBeNull();
		expect(screen.queryByRole('button')).toBeNull();
	});
});
