import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import { API_PATHS, fillPath, MAX_AI_REQUESTS_PER_DAY, MAX_ITEMS_PER_USER, USER_QUOTA_BYTES } from '@archeion/shared';

import { ROUTES, STORAGE_KEYS } from '@/constants/archeion';
import en from '@/i18n/locales/en.json';
import { chooseOption } from '@/test/chooseOption';
import { ANA, errorResponse, folder, mockApi, okResponse, ROOT_FOLDER_ID, type MockRoutes } from '@/test/mockApi';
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
		[`GET ${fillPath(API_PATHS.folderPath, { folderId: ROOT_FOLDER_ID })}`]: () =>
			okResponse({ items: [folder(ROOT_FOLDER_ID, null, '')] }),
		[`GET ${fillPath(API_PATHS.folderChildren, { folderId: ROOT_FOLDER_ID })}`]: () =>
			okResponse({ items: [], nextCursor: null, childCounts: {} }),
		[`POST ${API_PATHS.signOut}`]: () => {
			session.signedIn = false;

			return { status: 204, body: null };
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

		await vi.waitFor(() => expect(document.activeElement).toBe(heading));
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

	it('lists the trash with the views of the files, above the sections a short window can hide', async () => {
		mockApi(signedInRoutes({ signedIn: true }));
		renderRoute(ROUTES.home);

		const library = await screen.findByRole('list', { name: i18n.t('nav.sections.library') });

		expect(within(library).getByRole('link', { name: i18n.t('nav.trash') })).toBeDefined();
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

	it('on a narrow screen, keeps searching and New a tap away in the bar', async () => {
		vi.stubGlobal('matchMedia', narrowScreen);
		mockApi(signedInRoutes({ signedIn: true }));
		renderRoute(ROUTES.home);

		const user = userEvent.setup();
		const bar = await screen.findByRole('navigation', { name: i18n.t('layout.menuBar') });

		await user.click(within(bar).getByRole('button', { name: i18n.t('search.label') }));
		expect(document.activeElement).toBe(screen.getByRole('searchbox', { name: i18n.t('search.label') }));
		await user.keyboard('{Escape}');

		// One "New" on the screen: the bar's, the drawer has none of its own.
		expect(screen.getAllByRole('button', { name: i18n.t('newMenu.label') })).toHaveLength(1);
		await user.click(within(bar).getByRole('button', { name: i18n.t('newMenu.label') }));
		expect(screen.getByRole('button', { name: i18n.t('newText.title.txt') })).toBeDefined();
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
		const accountButton = screen.getByRole('button', { name: i18n.t('session.accountLabel', { email: ANA.email }) });

		await user.click(accountButton);
		expect(accountButton.getAttribute('aria-expanded')).toBe('true');
		await user.keyboard('{Escape}');
		expect(accountButton.getAttribute('aria-expanded')).toBe('false');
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

		await chooseOption(
			user,
			await screen.findByRole('combobox', { name: i18n.t('layout.languageLabel') }),
			i18n.t('layout.languages.en'),
		);

		expect(await screen.findByRole('heading', { level: 1, name: en.notFound.heading })).toBeDefined();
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

	it('keeps the API version out of what a signed-out visitor sees', async () => {
		const api = mockApi({});

		renderRoute(UNKNOWN_PATH);

		expect(await screen.findByRole('radiogroup', { name: i18n.t('theme.label') })).toBeDefined();
		expect(api.requests.map((request) => request.path)).not.toContain(API_PATHS.health);
	});

	it('shows how much of the account is taken, the whole card leading to the storage page', async () => {
		const byContentType = [{ contentType: 'application/pdf', bytes: 1536, files: 1 }];
		const aiRequests = {
			aiRequestsToday: 0,
			aiRequestsPerDay: MAX_AI_REQUESTS_PER_DAY,
			trashBytes: 0,
			trashFiles: 0,
			versionBytes: 0,
		};
		const usage = {
			usedBytes: 1536,
			quotaBytes: USER_QUOTA_BYTES,
			itemCount: 3,
			itemLimit: MAX_ITEMS_PER_USER,
			byContentType,
			...aiRequests,
		};

		mockApi({ ...signedInRoutes({ signedIn: true }), [`GET ${API_PATHS.meUsage}`]: () => okResponse(usage) });
		renderRoute(ROUTES.home);

		const bytes = i18n.t('storage.bytes', { used: '1,5 kB', quota: '1 GB' });
		const card = await screen.findByRole('link', { name: new RegExp(i18n.t('storage.manage')) });

		expect(within(card).getByText(bytes)).toBeDefined();
		// Some space taken never reads as nothing.
		expect(within(card).getByText(i18n.t('storage.underShare', { share: '1%' }))).toBeDefined();
		expect(card.getAttribute('data-tooltip')).toBe(i18n.t('storage.manage'));
		expect(card.getAttribute('href')).toBe(ROUTES.storage);
	});

	it('shows who is signed in and signs them out to the sign-in page', async () => {
		const api = mockApi(signedInRoutes({ signedIn: true }));

		// The editor's text kept when an earlier session ended: it must not wait for the next person.
		sessionStorage.setItem(STORAGE_KEYS.textDraft, '{}');
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('session.accountLabel', { email: ANA.email }) }));
		expect(screen.getByText(i18n.t('session.signedInAs', { email: ANA.email }))).toBeDefined();
		await user.click(screen.getByRole('button', { name: i18n.t('session.signOut') }));

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('signIn.heading') })).toBeDefined();
		expect(api.requests.some((request) => request.method === 'POST' && request.path === API_PATHS.signOut)).toBe(true);
		expect(screen.queryByRole('button', { name: i18n.t('session.accountLabel', { email: ANA.email }) })).toBeNull();
		expect(sessionStorage.getItem(STORAGE_KEYS.textDraft)).toBeNull();
	});

	it('stays signed in and says so when signing out fails', async () => {
		mockApi({
			...signedInRoutes({ signedIn: true }),
			[`POST ${API_PATHS.signOut}`]: () => errorResponse(500, 'internal_error'),
		});
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('session.accountLabel', { email: ANA.email }) }));
		await user.click(screen.getByRole('button', { name: i18n.t('session.signOut') }));

		expect(await screen.findByText(i18n.t('session.signOutFailed'))).toBeDefined();
		expect(screen.getByRole('heading', { level: 1, name: i18n.t('folders.rootName') })).toBeDefined();
	});

	it('keeps the assistant in the sidebar without a model on the server, its page saying what it needs', async () => {
		mockApi({
			...signedInRoutes({ signedIn: true }),
			[`GET ${API_PATHS.me}`]: () => okResponse({ ...ANA, isAssistantAvailable: false }),
		});
		renderRoute(ROUTES.home);

		const navigation = await screen.findByRole('navigation', { name: i18n.t('nav.label') });
		const user = userEvent.setup();

		await user.click(within(navigation).getByRole('link', { name: i18n.t('nav.assistant') }));

		expect(await screen.findByText(i18n.t('assistant.unavailable.title'))).toBeDefined();
	});

	it('says what collections are for while there is none, under the button that makes one', async () => {
		mockApi({
			...signedInRoutes({ signedIn: true }),
			[`GET ${API_PATHS.collections}`]: () => okResponse({ items: [] }),
		});
		renderRoute(ROUTES.home);

		const navigation = await screen.findByRole('navigation', { name: i18n.t('nav.label') });

		expect(await within(navigation).findByText(i18n.t('collections.navEmpty'))).toBeDefined();
		expect(within(navigation).getByRole('button', { name: i18n.t('collections.new') })).toBeDefined();
	});
});
