import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import { API_PATHS, locatedNodeSchema, type LocatedNode } from '@archeion/shared';

import { folderRoute, ROUTES, searchRoute } from '@/constants/archeion';
import { ANA, file, mockApi, okResponse, ROOT_FOLDER_ID } from '@/test/mockApi';
import { findRequest, mockDrive, WORK } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

const NOTES: LocatedNode = locatedNodeSchema.parse({
	node: file('01900000-0000-7000-8000-000000000030', ROOT_FOLDER_ID, 'notas da reunião.txt', 120),
	location: { id: ROOT_FOLDER_ID, name: '', isRoot: true },
	sharedUntil: null,
});

describe('SearchPage', () => {
	it('searches from the bar and shows what it found, with where it is', async () => {
		const api = mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${API_PATHS.search}`]: () => okResponse({ items: [NOTES], nextCursor: null }),
		});

		renderRoute(ROUTES.recent);

		const user = userEvent.setup();

		await user.type(await screen.findByRole('searchbox', { name: i18n.t('search.label') }), '  notas {Enter}');

		expect(
			await screen.findByRole('heading', { level: 1, name: i18n.t('search.resultsTitle', { text: 'notas' }) }),
		).toBeDefined();
		expect(await screen.findByText('notas da reunião.txt')).toBeDefined();
		expect(within(screen.getByRole('table')).getByRole('link', { name: i18n.t('folders.rootName') })).toBeDefined();
		expect(findRequest(api, 'GET', API_PATHS.search)?.query.get('q')).toBe('notas');
	});

	it('looks inside the folder it started in, and everywhere once asked', async () => {
		const api = mockDrive({
			extraRoutes: {
				[`GET ${API_PATHS.search}`]: () => okResponse({ items: [NOTES], nextCursor: null }),
				[`GET ${API_PATHS.searchContent}`]: () => okResponse({ items: [] }),
			},
		});

		renderRoute(folderRoute(WORK.id));

		const user = userEvent.setup();

		await user.type(await screen.findByRole('searchbox', { name: i18n.t('search.label') }), 'notas{Enter}');
		await screen.findByText('notas da reunião.txt');

		const placed = api.requests.filter((request) => request.path === API_PATHS.search).at(-1)?.query;

		expect([placed?.get('scope'), placed?.get('folderId')]).toEqual(['folder', WORK.id]);

		const where = screen.getByRole('combobox', { name: i18n.t('search.filters.place') });

		expect(where.textContent).toContain(i18n.t('search.filters.places.folder', { name: 'Trabalho' }));
		await user.click(where);
		await user.click(screen.getByRole('option', { name: i18n.t('search.filters.everywhere') }));

		await vi.waitFor(() =>
			expect(
				api.requests
					.filter((request) => request.path === API_PATHS.search)
					.at(-1)
					?.query.has('scope'),
			).toBe(false),
		);
	});

	it('shows the files whose text mentions the search, with the words marked', async () => {
		const snippet = [
			{ text: '… comunicar meu pedido de ', isMatch: false },
			{ text: 'demissão', isMatch: true },
			{ text: ' a partir de…', isMatch: false },
		];

		mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${API_PATHS.search}`]: () => okResponse({ items: [], nextCursor: null }),
			[`GET ${API_PATHS.searchContent}`]: () => okResponse({ items: [{ item: NOTES, snippet }] }),
		});

		renderRoute(searchRoute('demissão', null));

		const section = await screen.findByRole('region', { name: i18n.t('search.contentTitle', { count: 1 }) });

		expect(
			within(section).getByRole('button', { name: i18n.t('viewer.openLabel', { name: 'notas da reunião.txt' }) }),
		).toBeDefined();
		expect(within(section).getByText('demissão').tagName).toBe('MARK');
	});

	it('keeps the files whose text mentions the search under a filter, asking the server with the same filter', async () => {
		const snippet = [{ text: 'demissão', isMatch: true }];
		const api = mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${API_PATHS.search}`]: () => okResponse({ items: [], nextCursor: null }),
			[`GET ${API_PATHS.searchContent}`]: () => okResponse({ items: [{ item: NOTES, snippet }] }),
			[`GET ${API_PATHS.searchSimilar}`]: () => okResponse({ items: [] }),
		});

		renderRoute(`${searchRoute('demissão', null)}&type=document&size=small&modified=week`);

		expect(await screen.findByRole('region', { name: i18n.t('search.contentTitle', { count: 1 }) })).toBeDefined();

		const asked = findRequest(api, 'GET', API_PATHS.searchContent)?.query;

		expect([asked?.get('type'), asked?.get('size'), asked?.has('modifiedSince')]).toEqual(['document', 'small', true]);
		// The close names have no kind, date or size to hold to: they stay out of a filtered search.
		expect(findRequest(api, 'GET', API_PATHS.searchSimilar)).toBeUndefined();
	});

	it('offers the names close to a search that found nothing, a typo away', async () => {
		mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${API_PATHS.search}`]: () => okResponse({ items: [], nextCursor: null }),
			[`GET ${API_PATHS.searchContent}`]: () => okResponse({ items: [] }),
			[`GET ${API_PATHS.searchSimilar}`]: () => okResponse({ items: [NOTES] }),
		});

		renderRoute(searchRoute('ntoas', null));

		const section = await screen.findByRole('region', { name: i18n.t('search.similarTitle') });

		expect(
			within(section).getByRole('button', { name: i18n.t('viewer.openLabel', { name: 'notas da reunião.txt' }) }),
		).toBeDefined();
	});

	it('narrows the search with the facets, which stay in the address, and clears them at once', async () => {
		const api = mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${API_PATHS.search}`]: () => okResponse({ items: [NOTES], nextCursor: null }),
		});

		renderRoute(searchRoute('notas', null));

		const user = userEvent.setup();

		await user.click(await screen.findByRole('combobox', { name: i18n.t('search.filters.type') }));
		await user.click(screen.getByRole('option', { name: i18n.t('search.filters.types.document') }));
		await user.click(screen.getByRole('combobox', { name: i18n.t('search.filters.modified') }));
		await user.click(screen.getByRole('option', { name: i18n.t('search.filters.periods.week') }));
		await user.click(screen.getByRole('combobox', { name: i18n.t('search.filters.size') }));
		await user.click(screen.getByRole('option', { name: i18n.t('search.filters.sizes.large') }));

		await vi.waitFor(() =>
			expect(api.requests.findLast((request) => request.path === API_PATHS.search)?.query.get('size')).toBe('large'),
		);

		const last = api.requests.findLast((request) => request.path === API_PATHS.search);

		expect(last?.query.get('type')).toBe('document');
		expect(last?.query.get('size')).toBe('large');
		expect(screen.getByRole('combobox', { name: i18n.t('search.filters.type') }).textContent).toContain(
			i18n.t('search.filters.types.document'),
		);

		await user.click(screen.getByRole('button', { name: i18n.t('folders.filter.clear') }));

		await vi.waitFor(() =>
			expect(api.requests.findLast((request) => request.path === API_PATHS.search)?.query.has('type')).toBe(false),
		);
	});

	it('says when nothing matched', async () => {
		mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${API_PATHS.search}`]: () => okResponse({ items: [], nextCursor: null }),
		});
		renderRoute(searchRoute('xyz', null));

		expect(await screen.findByText(i18n.t('search.empty', { text: 'xyz' }))).toBeDefined();
	});

	it('asks for a text instead of searching for nothing', async () => {
		const api = mockApi({ [`GET ${API_PATHS.me}`]: () => okResponse(ANA) });

		renderRoute(ROUTES.search);

		expect(await screen.findByText(i18n.t('search.noText'))).toBeDefined();
		expect(findRequest(api, 'GET', API_PATHS.search)).toBeUndefined();
	});
});
