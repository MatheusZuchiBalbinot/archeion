import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS, fillPath, type LocatedNode } from '@archeion/shared';

import { ROUTES, STORAGE_KEYS } from '@/constants/archeion';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { ANA, file, mockApi, okResponse, type MockRoutes } from '@/test/mockApi';
import { findRequest, HOME, mockDrive } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';
import { pickRowAction } from '@/test/rowActions';

const CONTRACT = { ...file('01900000-0000-7000-8000-000000000020', HOME.id, 'contrato.pdf', 1536), isStarred: true };
const STARRED: LocatedNode = { node: CONTRACT, location: { id: HOME.id, name: 'Casa', isRoot: false }, sharedUntil: '2026-11-05T12:00:00.000Z' };

// A signed-in person with one favorite; unstarring it empties the list.
function starredRoutes(): MockRoutes {
	let items: ReadonlyArray<LocatedNode> = [STARRED];

	return {
		[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
		[`GET ${API_PATHS.starred}`]: () => okResponse({ items, nextCursor: null }),
		[`DELETE ${fillPath(API_PATHS.nodeStar, { nodeId: CONTRACT.id })}`]: () => {
			items = [];

			return okResponse({ ...CONTRACT, isStarred: false });
		},
		[`POST ${API_PATHS.nodesStar}`]: () => {
			items = [];

			return okResponse({ items: [{ ...CONTRACT, isStarred: false }] });
		},
	};
}

describe('StarredPage', () => {
	it('lists the favorites with where each one is, a star and a shared mark', async () => {
		mockApi(starredRoutes());
		renderRoute(ROUTES.starred);

		const row = await screen.findByRole('row', { name: /contrato\.pdf/ });

		expect(within(row).getByRole('link', { name: 'Casa' }).getAttribute('href')).toContain(HOME.id);
		expect(within(row).getByText(i18n.t('favorites.badge'))).toBeDefined();
		expect(within(row).getByText(i18n.t('shares.badge'))).toBeDefined();
		expect(screen.getByRole('link', { name: i18n.t('nav.starred') }).getAttribute('aria-current')).toBe('page');
	});

	it('goes from the menu to the folder the favorite is in', async () => {
		mockDrive({ extraRoutes: starredRoutes() });
		renderRoute(ROUTES.starred);

		const user = userEvent.setup();

		await pickRowAction(user, 'contrato.pdf', i18n.t('folders.showInFolder'));

		expect(await screen.findByRole('heading', { level: 1, name: 'Casa' })).toBeDefined();
	});

	it('shows the favorite as on in the actions menu, turns it off there, and the item leaves the list', async () => {
		const api = mockApi(starredRoutes());

		renderRoute(ROUTES.starred);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('folders.actionsLabel', { name: 'contrato.pdf' }) }));

		const favorite = screen.getByRole('button', { name: i18n.t('favorites.menuItem') });

		expect(favorite.getAttribute('aria-pressed')).toBe('true');
		await user.click(favorite);

		expect(await screen.findByText(i18n.t('favorites.empty'))).toBeDefined();
		expect(findRequest(api, 'DELETE', fillPath(API_PATHS.nodeStar, { nodeId: CONTRACT.id }))).toBeDefined();
	});

	it('selects favorites and takes their stars away at once', async () => {
		const api = mockApi(starredRoutes());

		renderRoute(ROUTES.starred);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('checkbox', { name: i18n.t('bulk.select', { name: 'contrato.pdf' }) }));
		await user.click(within(screen.getByRole('region', { name: i18n.t('bulk.label') })).getByRole('button', { name: i18n.t('bulk.unstar') }));

		expect(await screen.findByText(i18n.t('bulk.toasts.unstarred', { count: 1 }))).toBeDefined();
		expect(findRequest(api, 'POST', API_PATHS.nodesStar)?.body).toEqual({ nodeIds: [CONTRACT.id], isStarred: false });
	});

	it('switches to the grid, remembers it, and has no detectable accessibility violations there', async () => {
		mockApi(starredRoutes());
		renderRoute(ROUTES.starred);

		const user = userEvent.setup();

		await screen.findByText('contrato.pdf');
		await user.click(screen.getByRole('button', { name: i18n.t('layout.viewMode.grid') }));

		expect(screen.queryByRole('table')).toBeNull();
		expect(screen.getByRole('region', { name: i18n.t('folders.sections.files') })).toBeDefined();
		expect(screen.getByRole('button', { name: i18n.t('layout.viewMode.grid') }).getAttribute('aria-pressed')).toBe('true');
		expect(localStorage.getItem(STORAGE_KEYS.viewMode)).toBe('grid');
		await expectNoAxeViolations();
	});
});
