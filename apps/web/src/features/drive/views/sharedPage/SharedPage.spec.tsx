import { screen, within } from '@testing-library/react';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS, EXPIRING_SOON_DAYS } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { file, okResponse } from '@/test/mockApi';
import { HOME, mockDrive } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

const RENT = file('01900000-0000-7000-8000-000000000091', HOME.id, 'aluguel.pdf', 1536);
const IN_HOME = { id: HOME.id, name: 'Casa', isRoot: false };
const UNTIL = '2026-11-02T12:00:00.000Z';
const NO_LINKS = { shares: [], uploadLinks: [], albums: [], folderLinks: [] };

describe('SharedPage', () => {
	it('sums up every shared file from the server, more than the page of the list it loaded', async () => {
		mockDrive({
			extraRoutes: {
				[`GET ${API_PATHS.shared}`]: () =>
					okResponse({ items: [{ node: RENT, location: IN_HOME, sharedUntil: UNTIL }], nextCursor: 'more' }),
				[`GET ${API_PATHS.sharedSummary}`]: () => okResponse({ items: 42, expiringSoon: 3 }),
				[`GET ${API_PATHS.activeLinks}`]: () => okResponse(NO_LINKS),
			},
		});
		renderRoute(ROUTES.shared);

		const active = (await screen.findByText(i18n.t('sharedView.summary.active', { count: 42 }))).closest('li');
		const expiring = screen
			.getByText(i18n.t('sharedView.summary.expiringSoon', { count: 3, days: EXPIRING_SOON_DAYS }))
			.closest('li');

		expect(active === null ? null : within(active).getByText('42')).toBeDefined();
		expect(expiring === null ? null : within(expiring).getByText('3')).toBeDefined();
		expect(await screen.findByText('aluguel.pdf')).toBeDefined();
	});

	it('shows no summary while nothing is shared', async () => {
		mockDrive({
			extraRoutes: {
				[`GET ${API_PATHS.shared}`]: () => okResponse({ items: [], nextCursor: null }),
				[`GET ${API_PATHS.sharedSummary}`]: () => okResponse({ items: 0, expiringSoon: 0 }),
				[`GET ${API_PATHS.activeLinks}`]: () => okResponse(NO_LINKS),
			},
		});
		renderRoute(ROUTES.shared);

		expect(await screen.findByText(i18n.t('sharedView.empty'))).toBeDefined();
		expect(screen.queryByText(i18n.t('sharedView.summary.whoOpened'))).toBeNull();
	});
});
