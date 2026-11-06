import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import { API_PATHS, documentPageSchema } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { ANA, errorResponse, file, mockApi, okResponse, type MockApi, type MockRequest, type MockResponse } from '@/test/mockApi';
import { HOME } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

const IN_HOME = { id: HOME.id, name: 'Casa', isRoot: false };
const BILL = file('01900000-0000-7000-8000-0000000000d1', HOME.id, 'luz.pdf', 2048);
const RENT = file('01900000-0000-7000-8000-0000000000d2', HOME.id, 'aluguel.pdf', 2048);
const EXTRACTED_AT = '2026-10-31T12:00:00.000Z';
const ALL = documentPageSchema.parse({
	items: [
		{
			item: { node: BILL, location: IN_HOME, sharedUntil: null },
			fields: {
				documentKind: 'bill',
				amountCents: 51_234,
				currency: 'BRL',
				documentDate: '2026-10-05',
				dueDate: '2026-10-20',
				counterparty: 'Enel',
				extractedAt: EXTRACTED_AT,
			},
		},
		{
			item: { node: RENT, location: IN_HOME, sharedUntil: null },
			fields: {
				documentKind: 'receipt',
				amountCents: 210_000,
				currency: 'BRL',
				documentDate: '2026-09-30',
				dueDate: null,
				counterparty: null,
				extractedAt: EXTRACTED_AT,
			},
		},
	],
	nextCursor: null,
});

// The receipts alone when asked for them; nothing over a large least amount.
function answer(request: MockRequest): MockResponse {
	if (request.query.get('kind') === 'receipt') {
		return okResponse({ items: ALL.items.slice(1), nextCursor: null });
	}

	return request.query.has('minAmountCents') ? okResponse({ items: [], nextCursor: null }) : okResponse(ALL);
}

function lastDocumentsQuery(api: MockApi): URLSearchParams | undefined {
	return api.requests.filter((request) => request.path === API_PATHS.documents).at(-1)?.query;
}

describe('DocumentsPage', () => {
	it('lists the documents with what was read from them, and filters them by kind and least amount', async () => {
		const api = mockApi({ [`GET ${API_PATHS.me}`]: () => okResponse(ANA), [`GET ${API_PATHS.documents}`]: answer });

		renderRoute(ROUTES.documents);

		const table = await screen.findByRole('table', { name: i18n.t('documents.title') });

		expect(within(table).getAllByRole('row')).toHaveLength(3);
		expect(within(table).getByText('Enel')).toBeDefined();
		expect(within(table).getByText(i18n.t('documents.kinds.receipt'))).toBeDefined();
		await expectNoAxeViolations();

		const user = userEvent.setup();

		await user.click(screen.getByRole('combobox', { name: i18n.t('documents.filters.kind') }));
		await user.click(screen.getByRole('option', { name: i18n.t('documents.kinds.receipt') }));

		await vi.waitFor(() => expect(lastDocumentsQuery(api)?.get('kind')).toBe('receipt'));
		expect(await screen.findByText('aluguel.pdf')).toBeDefined();

		await user.click(screen.getByRole('button', { name: i18n.t('folders.filter.clear') }));
		await user.type(screen.getByLabelText(i18n.t('documents.filters.minAmount')), '5000');

		await vi.waitFor(() => expect(lastDocumentsQuery(api)?.get('minAmountCents')).toBe('500000'));
		expect(await screen.findByText(i18n.t('documents.emptyFiltered'))).toBeDefined();
	});

	it('filters by the month picked in its picker, which passes axe while open', async () => {
		const api = mockApi({ [`GET ${API_PATHS.me}`]: () => okResponse(ANA), [`GET ${API_PATHS.documents}`]: answer });

		renderRoute(ROUTES.documents);
		await screen.findByRole('table', { name: i18n.t('documents.title') });

		const user = userEvent.setup();
		const monthLabel = i18n.t('documents.filters.month');

		await user.click(screen.getByRole('button', { name: monthLabel }));

		const picker = screen.getByRole('dialog');

		await expectNoAxeViolations();
		await user.click(within(picker).getByRole('button', { name: i18n.t('monthPicker.previousYear') }));
		await user.click(within(picker).getAllByRole('button', { pressed: false })[2] ?? picker);

		const expectedYear = new Date().getFullYear() - 1;

		await vi.waitFor(() => expect(lastDocumentsQuery(api)?.get('month')).toBe(`${String(expectedYear)}-03`));
	});

	it('without a model, still lists what was read but offers no reading', async () => {
		mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse({ ...ANA, isAssistantAvailable: false }),
			[`GET ${API_PATHS.documents}`]: answer,
			[`GET ${API_PATHS.documentsPending}`]: () => okResponse({ count: 5 }),
		});
		renderRoute(ROUTES.documents);

		const table = await screen.findByRole('table', { name: i18n.t('documents.title') });

		expect(within(table).getByText('Enel')).toBeDefined();
		expect(screen.queryByRole('button', { name: i18n.t('documents.readAll.start', { count: 5 }) })).toBeNull();
	});

	it('reads every file that looks like a document at once, batch after batch, then says how many', async () => {
		const batches = [
			{ read: 3, failed: 0, remaining: 2 },
			{ read: 2, failed: 0, remaining: 0 },
		];
		const api = mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${API_PATHS.documents}`]: answer,
			[`GET ${API_PATHS.documentsPending}`]: () => okResponse({ count: 5 }),
			[`POST ${API_PATHS.documentsRead}`]: () => okResponse(batches.shift() ?? { read: 0, failed: 0, remaining: 0 }),
		});

		renderRoute(ROUTES.documents);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('documents.readAll.start', { count: 5 }) }));

		expect(await screen.findByText(i18n.t('documents.readAll.done', { count: 5 }))).toBeDefined();
		expect(api.requests.filter((request) => request.path === API_PATHS.documentsRead)).toHaveLength(2);
	});

	it('stops reading when the requests of the day run out, and says so', async () => {
		mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${API_PATHS.documents}`]: answer,
			[`GET ${API_PATHS.documentsPending}`]: () => okResponse({ count: 4 }),
			[`POST ${API_PATHS.documentsRead}`]: () => errorResponse(429, 'ai_quota_reached'),
		});

		renderRoute(ROUTES.documents);

		await userEvent.setup().click(await screen.findByRole('button', { name: i18n.t('documents.readAll.start', { count: 4 }) }));

		expect(await screen.findByText(i18n.t('assistant.errors.quotaReached'))).toBeDefined();
		expect(screen.queryByText(i18n.t('documents.readAll.done', { count: 0 }))).toBeNull();
	});
});
