import { act, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import { API_PATHS, documentPageSchema } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import {
	ANA,
	errorResponse,
	file,
	mockApi,
	okResponse,
	type MockApi,
	type MockRequest,
	type MockResponse,
} from '@/test/mockApi';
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
		// Nothing listed, nothing to export.
		expect(screen.getByRole('button', { name: i18n.t('documents.export') }).hasAttribute('disabled')).toBe(true);
	});

	it('says the kind and the date under the name too, for the narrow screens that hide their columns', async () => {
		mockApi({ [`GET ${API_PATHS.me}`]: () => okResponse(ANA), [`GET ${API_PATHS.documents}`]: answer });

		renderRoute(ROUTES.documents);

		const billRow = await screen.findByRole('rowheader', { name: /luz\.pdf/ });
		const rentRow = screen.getByRole('rowheader', { name: /aluguel\.pdf/ });

		expect(billRow.textContent).toContain(`${i18n.t('documents.kinds.bill')} · 5 de out. de 2026`);
		expect(rentRow.textContent).toContain(`${i18n.t('documents.kinds.receipt')} · 30 de set. de 2026`);
	});

	it('keeps the filters in the address: leaving and coming back keeps them', async () => {
		mockApi({ [`GET ${API_PATHS.me}`]: () => okResponse(ANA), [`GET ${API_PATHS.documents}`]: answer });

		const { router } = renderRoute(ROUTES.documents);
		const user = userEvent.setup();

		await screen.findByRole('table', { name: i18n.t('documents.title') });
		await user.click(screen.getByRole('combobox', { name: i18n.t('documents.filters.kind') }));
		await user.click(screen.getByRole('option', { name: i18n.t('documents.kinds.receipt') }));

		await vi.waitFor(() => expect(router.state.location.search).toBe('?kind=receipt'));

		await act(() => router.navigate(ROUTES.recent));
		await act(() => router.navigate(-1));

		expect(await screen.findByRole('combobox', { name: i18n.t('documents.filters.kind') })).toHaveProperty(
			'textContent',
			expect.stringContaining(i18n.t('documents.kinds.receipt')),
		);
	});

	it('exports the filtered documents as a CSV file, and selects them to act on several', async () => {
		mockApi({ [`GET ${API_PATHS.me}`]: () => okResponse(ANA), [`GET ${API_PATHS.documents}`]: answer });

		const saved: Array<Blob> = [];

		// jsdom has no object URLs: a stand-in that keeps what would be saved, undone after the test.
		class SavingUrl extends URL {
			static override createObjectURL(blob: Blob): string {
				saved.push(blob);

				return 'blob:csv';
			}

			static override revokeObjectURL(): void {}
		}

		vi.stubGlobal('URL', SavingUrl);
		vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
		renderRoute(ROUTES.documents);

		const user = userEvent.setup();
		const table = await screen.findByRole('table', { name: i18n.t('documents.title') });

		await user.click(screen.getByRole('button', { name: i18n.t('documents.export') }));
		await vi.waitFor(() => expect(saved).toHaveLength(1));
		expect(await saved[0]?.text()).toContain(
			'"luz.pdf","Conta","2026-10-05","2026-10-20","512.34","BRL","Enel","Casa"',
		);

		await user.click(within(table).getByRole('checkbox', { name: i18n.t('bulk.select', { name: 'luz.pdf' }) }));
		expect(screen.getByRole('region', { name: i18n.t('bulk.label') })).toBeDefined();
		expect(
			within(table).getByRole('button', { name: i18n.t('folders.actionsLabel', { name: 'luz.pdf' }) }),
		).toBeDefined();
	});

	it('adds up what the filters keep, charts the months, and filters by a party or a month picked there', async () => {
		const summary = {
			count: 2,
			totals: [{ currency: 'BRL', amountCents: 261_234 }],
			spentByMonth: [
				{ month: '2026-09', currency: 'BRL', amountCents: 210_000 },
				{ month: '2026-10', currency: 'BRL', amountCents: 51_234 },
			],
		};
		const api = mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${API_PATHS.documents}`]: answer,
			[`GET ${API_PATHS.documentsSummary}`]: () => okResponse(summary),
		});

		renderRoute(ROUTES.documents);

		const user = userEvent.setup();
		// The table's last line: every document the filters keep, under the amounts.
		const totalRow = (
			await screen.findByRole('rowheader', { name: i18n.t('documents.summary.total', { count: 2 }) })
		).closest('tr');

		expect(totalRow?.parentElement?.tagName).toBe('TFOOT');
		expect(totalRow === null ? null : within(totalRow).getByText('R$ 2.612,34')).toBeDefined();

		await user.click(
			screen.getByRole('button', { name: i18n.t('documents.filters.byCounterparty', { name: 'Enel' }) }),
		);
		await vi.waitFor(() => expect(lastDocumentsQuery(api)?.get('counterparty')).toBe('Enel'));

		await user.click(screen.getByRole('button', { name: i18n.t('documents.filters.dueSoon', { days: 30 }) }));
		await vi.waitFor(() => expect(lastDocumentsQuery(api)?.get('dueWithinDays')).toBe('30'));

		await user.click(screen.getByRole('button', { name: /^outubro de 2026/ }));
		await vi.waitFor(() => expect(lastDocumentsQuery(api)?.get('month')).toBe('2026-10'));
	});

	it('charts every month the other filters keep, tells more of one on hover, and lets go of a month picked again', async () => {
		const summary = {
			count: 3,
			totals: [{ currency: 'BRL', amountCents: 400_000 }],
			spentByMonth: [
				{ month: '2026-08', currency: 'BRL', amountCents: 100_000 },
				{ month: '2026-10', currency: 'BRL', amountCents: 300_000 },
			],
		};
		const api = mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${API_PATHS.documents}`]: answer,
			[`GET ${API_PATHS.documentsSummary}`]: () => okResponse(summary),
		});

		renderRoute(ROUTES.documents);

		const user = userEvent.setup();
		const chart = await screen.findByRole('figure', { name: i18n.t('documents.spending.title') });
		const october = within(chart).getByRole('button', { name: /^outubro de 2026/ });

		// The month with nothing spent is there, at zero.
		expect(within(chart).getByRole('button', { name: /^setembro de 2026/ })).toBeDefined();
		await user.hover(october);
		expect(within(chart).getByRole('tooltip').textContent).toContain(
			i18n.t('documents.spending.share', { share: '75%' }),
		);

		await user.click(october);
		await vi.waitFor(() => expect(lastDocumentsQuery(api)?.get('month')).toBe('2026-10'));
		expect(october.getAttribute('aria-pressed')).toBe('true');

		await user.click(october);
		await vi.waitFor(() => expect(lastDocumentsQuery(api)?.get('month')).toBeNull());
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

		await userEvent
			.setup()
			.click(await screen.findByRole('button', { name: i18n.t('documents.readAll.start', { count: 4 }) }));

		expect(await screen.findByText(i18n.t('assistant.errors.quotaReached'))).toBeDefined();
		expect(screen.queryByText(i18n.t('documents.readAll.done', { count: 0 }))).toBeNull();
	});
});
