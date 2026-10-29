import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS, locatedNodeSchema, type LocatedNode } from '@archeion/shared';

import { ROUTES, searchRoute } from '@/app/routes';
import { ANA, file, mockApi, okResponse, ROOT_FOLDER_ID } from '@/test/mockApi';
import { findRequest } from '@/test/mockDrive';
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

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('search.resultsTitle', { text: 'notas' }) })).toBeDefined();
		expect(await screen.findByText('notas da reunião.txt')).toBeDefined();
		expect(within(screen.getByRole('table')).getByRole('link', { name: i18n.t('folders.rootName') })).toBeDefined();
		expect(findRequest(api, 'GET', API_PATHS.search)?.query.get('q')).toBe('notas');
	});

	it('says when nothing matched', async () => {
		mockApi({ [`GET ${API_PATHS.me}`]: () => okResponse(ANA), [`GET ${API_PATHS.search}`]: () => okResponse({ items: [], nextCursor: null }) });
		renderRoute(searchRoute('xyz'));

		expect(await screen.findByText(i18n.t('search.empty', { text: 'xyz' }))).toBeDefined();
	});

	it('asks for a text instead of searching for nothing', async () => {
		const api = mockApi({ [`GET ${API_PATHS.me}`]: () => okResponse(ANA) });

		renderRoute(ROUTES.search);

		expect(await screen.findByText(i18n.t('search.noText'))).toBeDefined();
		expect(findRequest(api, 'GET', API_PATHS.search)).toBeUndefined();
	});
});
