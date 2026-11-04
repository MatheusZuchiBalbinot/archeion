import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import { API_PATHS, fillApiPath, MAX_AI_REQUESTS_PER_DAY, MAX_ITEMS_PER_USER, USER_QUOTA_BYTES } from '@archeion/shared';

import { ROUTES } from '@/constants/routes';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { LOCALES } from '@/i18n/i18n';
import { chooseOption } from '@/test/chooseOption';
import { ANA, errorResponse, folder, mockApi, okResponse, ROOT_FOLDER_ID, TEST_API_VERSION, type MockRoutes } from '@/test/mockApi';
import { renderRoute } from '@/test/renderRoute';

import { SIDEBAR_DEFAULT_WIDTH, SIDEBAR_MIN_WIDTH } from '../sidebar/sidebarWidth/sidebarWidth';

const UNKNOWN_PATH = '/no-such-page';

// Every width query matches, as on a phone; nothing else does.
function narrowScreen(query: string): MediaQueryList {
	return {
		matches: query.includes('max-width'),
		media: query,
		onchange: null,
		addEventListener: () => undefined,
		removeEventListener: () => undefined,
		addListener: () => undefined,
		removeListener: () => undefined,
		dispatchEvent: () => false,
	};
}

// A signed-in person whose root folder is empty; `signedIn` turns false once they sign out.
function signedInRoutes(session: { signedIn: boolean }): MockRoutes {
	return {
		[`GET ${API_PATHS.me}`]: () => (session.signedIn ? okResponse(ANA) : errorResponse(401, 'unauthorized')),
		[`GET ${fillApiPath(API_PATHS.folderPath, { folderId: ROOT_FOLDER_ID })}`]: () => okResponse({ items: [folder(ROOT_FOLDER_ID, null, '')] }),
		[`GET ${fillApiPath(API_PATHS.folderChildren, { folderId: ROOT_FOLDER_ID })}`]: () => okResponse({ items: [], nextCursor: null }),
		[`POST ${API_PATHS.signOut}`]: () => {
			session.signedIn = false;

			return okResponse({ logoutUrl: null });
		},
	};
}

describe('AppLayout', () => {
	it('makes the skip link the first Tab stop and points it at the main landmark', async () => {
		mockApi({});
		renderRoute(UNKNOWN_PATH);

		const user = userEvent.setup();
		const skipLink = screen.getByRole('link', { name: i18n.t('layout.skipToContent') });

		await user.tab();

		expect(document.activeElement).toBe(skipLink);
		expect(skipLink.getAttribute('href')).toBe(`#${screen.getByRole('main').id}`);
	});

	it('moves focus to the new page heading after a navigation', async () => {
		mockApi(signedInRoutes({ signedIn: true }));
		renderRoute(UNKNOWN_PATH);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('link', { name: i18n.t('notFound.backHome') }));

		const heading = await screen.findByRole('heading', { level: 1, name: i18n.t('folders.rootName') });

		expect(document.activeElement).toBe(heading);
	});

	it('keeps the browser focus on the first load', () => {
		mockApi({});
		renderRoute(UNKNOWN_PATH);

		expect(document.activeElement).toBe(document.body);
	});

	it('resizes the sidebar from the keyboard on its edge, remembers the width, and puts the default back on a double click', async () => {
		localStorage.setItem(STORAGE_KEYS.sidebarWidth, '300');
		mockApi(signedInRoutes({ signedIn: true }));
		renderRoute(ROUTES.home);

		const user = userEvent.setup();
		const edge = await screen.findByRole('separator', { name: i18n.t('layout.resizeSidebar') });
		const shell = document.querySelector('[data-layout="app"]');

		expect(edge.getAttribute('aria-valuenow')).toBe('300');
		expect(edge.getAttribute('data-tooltip')).toBe(i18n.t('layout.resizeSidebarHint'));
		expect(edge.getAttribute('aria-controls')).toBe(screen.getByRole('banner').id);

		edge.focus();
		await user.keyboard('{ArrowRight}');

		expect(edge.getAttribute('aria-valuenow')).toBe('316');
		expect(shell?.getAttribute('style')).toContain('--sidebar-width: 316px');
		expect(localStorage.getItem(STORAGE_KEYS.sidebarWidth)).toBe('316');

		await user.keyboard('{Home}');

		expect(edge.getAttribute('aria-valuenow')).toBe(String(SIDEBAR_MIN_WIDTH));

		await user.dblClick(edge);

		expect(edge.getAttribute('aria-valuenow')).toBe(String(SIDEBAR_DEFAULT_WIDTH));
	});

	it('folds a section of the sidebar, remembers it, and still shows the page open inside it', async () => {
		mockApi(signedInRoutes({ signedIn: true }));
		renderRoute(ROUTES.home);

		const user = userEvent.setup();
		const tools = await screen.findByRole('button', { name: i18n.t('nav.sections.tools') });
		const nav = screen.getByRole('navigation', { name: i18n.t('nav.label') });

		expect(tools.getAttribute('aria-expanded')).toBe('true');
		await user.click(tools);

		expect(tools.getAttribute('aria-expanded')).toBe('false');
		expect(within(nav).queryByRole('link', { name: i18n.t('nav.assistant') })).toBeNull();
		expect(localStorage.getItem(STORAGE_KEYS.navCollapsed)).toBe('["tools"]');
	});

	it('keeps the current page in sight in a folded section', async () => {
		localStorage.setItem(STORAGE_KEYS.navCollapsed, '["tools"]');
		mockApi(signedInRoutes({ signedIn: true }));
		renderRoute(ROUTES.rules);

		const nav = await screen.findByRole('navigation', { name: i18n.t('nav.label') });

		expect(
			within(nav)
				.getByRole('link', { name: i18n.t('nav.rules') })
				.getAttribute('aria-current'),
		).toBe('page');
		expect(within(nav).queryByRole('link', { name: i18n.t('nav.assistant') })).toBeNull();
	});

	it('on a narrow screen, opens the sidebar as a drawer and closes it with Escape or by opening a page', async () => {
		vi.stubGlobal('matchMedia', narrowScreen);
		mockApi(signedInRoutes({ signedIn: true }));
		renderRoute(ROUTES.home);

		const user = userEvent.setup();
		const menuButton = await screen.findByRole('button', { name: i18n.t('layout.openMenu') });

		// The drawer keeps its own width: no edge to drag.
		expect(screen.queryByRole('separator', { name: i18n.t('layout.resizeSidebar') })).toBeNull();
		await user.click(menuButton);

		expect(menuButton.getAttribute('aria-expanded')).toBe('true');
		expect(document.activeElement).toBe(screen.getByRole('button', { name: i18n.t('layout.closeMenu') }));
		// The page behind it is out of reach while it is open.
		expect(screen.getByRole('main').closest('[inert]')).not.toBeNull();

		// A menu opened inside the drawer takes the first Escape; the drawer, the next one.
		const newButton = screen.getByRole('button', { name: i18n.t('newMenu.label') });

		await user.click(newButton);
		expect(newButton.getAttribute('aria-expanded')).toBe('true');
		await user.keyboard('{Escape}');
		expect(newButton.getAttribute('aria-expanded')).toBe('false');
		expect(menuButton.getAttribute('aria-expanded')).toBe('true');

		await user.keyboard('{Escape}');

		expect(menuButton.getAttribute('aria-expanded')).toBe('false');
		expect(document.activeElement).toBe(menuButton);
		expect(screen.getByRole('main').closest('[inert]')).toBeNull();

		await user.click(menuButton);
		await user.click(screen.getByRole('link', { name: i18n.t('nav.recent') }));

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('recent.title') })).toBeDefined();
		expect(menuButton.getAttribute('aria-expanded')).toBe('false');
	});

	it('switches the language, updates <html lang> and remembers the choice', async () => {
		mockApi({});
		renderRoute(UNKNOWN_PATH);

		const user = userEvent.setup();

		await chooseOption(user, await screen.findByRole('combobox', { name: i18n.t('layout.languageLabel') }), i18n.t('layout.languages.en'));

		expect(await screen.findByRole('heading', { level: 1, name: LOCALES.en.notFound.heading })).toBeDefined();
		expect(document.documentElement.lang).toBe('en');
		expect(localStorage.getItem(STORAGE_KEYS.language)).toBe('en');
	});

	it('switches between the light and dark themes, and back to the system’s', async () => {
		mockApi({});
		renderRoute(UNKNOWN_PATH);

		const user = userEvent.setup();
		const theme = await screen.findByRole('radiogroup', { name: i18n.t('theme.label') });

		await user.click(within(theme).getByRole('radio', { name: i18n.t('theme.choices.light') }));

		expect(document.documentElement.dataset['theme']).toBe('light');
		expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe('light');

		await user.click(within(theme).getByRole('radio', { name: i18n.t('theme.choices.system') }));

		expect(document.documentElement.dataset['theme']).toBeUndefined();
		expect(localStorage.getItem(STORAGE_KEYS.theme)).toBeNull();
	});

	it('shows the API version', async () => {
		mockApi({});
		renderRoute(UNKNOWN_PATH);

		expect(await screen.findByText(i18n.t('layout.apiHealth.ready', { version: TEST_API_VERSION }))).toBeDefined();
	});

	it('shows how much of the account is taken, the whole card leading to the storage page', async () => {
		const byContentType = [{ contentType: 'application/pdf', bytes: 1536, files: 1 }];
		const aiRequests = { aiRequestsToday: 0, aiRequestsPerDay: MAX_AI_REQUESTS_PER_DAY };
		const usage = { usedBytes: 1536, quotaBytes: USER_QUOTA_BYTES, itemCount: 3, itemLimit: MAX_ITEMS_PER_USER, byContentType, ...aiRequests };

		mockApi({ ...signedInRoutes({ signedIn: true }), [`GET ${API_PATHS.meUsage}`]: () => okResponse(usage) });
		renderRoute(ROUTES.home);

		const bytes = i18n.t('storage.bytes', { used: '1,5 kB', quota: '1 GB' });
		const card = await screen.findByRole('link', { name: new RegExp(i18n.t('storage.manage')) });

		expect(within(card).getByText(bytes)).toBeDefined();
		expect(card.getAttribute('data-tooltip')).toBe(i18n.t('storage.manage'));
		expect(card.getAttribute('href')).toBe(ROUTES.storage);
	});

	it('shows who is signed in and signs them out to the sign-in page', async () => {
		const api = mockApi(signedInRoutes({ signedIn: true }));

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('session.accountLabel', { email: ANA.email }) }));
		expect(screen.getByText(i18n.t('session.signedInAs', { email: ANA.email }))).toBeDefined();
		await user.click(screen.getByRole('button', { name: i18n.t('session.signOut') }));

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('signIn.heading') })).toBeDefined();
		expect(api.requests.some((request) => request.method === 'POST' && request.path === API_PATHS.signOut)).toBe(true);
		expect(screen.queryByRole('button', { name: i18n.t('session.accountLabel', { email: ANA.email }) })).toBeNull();
	});

	it('tightens the lists with the compact switch in the account menu, and remembers it', async () => {
		mockApi(signedInRoutes({ signedIn: true }));
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('session.accountLabel', { email: ANA.email }) }));

		const compact = screen.getByRole('switch', { name: i18n.t('density.compact') });

		await user.click(compact);

		expect(compact.getAttribute('aria-checked')).toBe('true');
		expect(document.documentElement.dataset['density']).toBe('compact');
		expect(localStorage.getItem(STORAGE_KEYS.density)).toBe('compact');

		await user.click(compact);

		expect(document.documentElement.dataset['density']).toBeUndefined();
		expect(localStorage.getItem(STORAGE_KEYS.density)).toBeNull();
	});

	it('stays signed in and says so when signing out fails', async () => {
		mockApi({ ...signedInRoutes({ signedIn: true }), [`POST ${API_PATHS.signOut}`]: () => errorResponse(500, 'internal_error') });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('session.accountLabel', { email: ANA.email }) }));
		await user.click(screen.getByRole('button', { name: i18n.t('session.signOut') }));

		expect(await screen.findByText(i18n.t('session.signOutFailed'))).toBeDefined();
		expect(screen.getByRole('heading', { level: 1, name: i18n.t('folders.rootName') })).toBeDefined();
	});

	it('deletes the account only with its email typed again, then leaves for the sign-in page', async () => {
		const routes = signedInRoutes({ signedIn: true });
		const api = mockApi({ ...routes, [`DELETE ${API_PATHS.me}`]: () => okResponse({ logoutUrl: null }) });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('session.accountLabel', { email: ANA.email }) }));
		await user.click(screen.getByRole('button', { name: i18n.t('session.deleteAccount.menu') }));

		const dialog = await screen.findByRole('dialog', { name: i18n.t('session.deleteAccount.title') });
		const input = within(dialog).getByLabelText(i18n.t('session.deleteAccount.label'));
		const confirm = within(dialog).getByRole('button', { name: i18n.t('session.deleteAccount.confirm') });

		await user.type(input, 'bruno@example.com');
		await user.click(confirm);

		expect(input.getAttribute('aria-invalid')).toBe('true');
		expect(within(dialog).getByText(i18n.t('session.deleteAccount.mismatch'))).toBeDefined();
		expect(api.requests.some((request) => request.method === 'DELETE')).toBe(false);

		await user.clear(input);
		await user.type(input, ANA.email);
		await user.click(confirm);

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('signIn.heading') })).toBeDefined();
		expect(api.requests.find((request) => request.method === 'DELETE' && request.path === API_PATHS.me)?.body).toEqual({ confirmation: ANA.email });
	});

	it('leaves the assistant out of the sidebar when the server has no model', async () => {
		mockApi({ ...signedInRoutes({ signedIn: true }), [`GET ${API_PATHS.me}`]: () => okResponse({ ...ANA, isAssistantAvailable: false }) });
		renderRoute(ROUTES.home);

		const navigation = await screen.findByRole('navigation', { name: i18n.t('nav.label') });

		expect(within(navigation).getByRole('link', { name: i18n.t('nav.rules') })).toBeDefined();
		expect(within(navigation).queryByRole('link', { name: i18n.t('nav.assistant') })).toBeNull();
	});
});
