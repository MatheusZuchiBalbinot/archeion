import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS, fillPath, RETURN_TO_PARAM } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { ANA, errorResponse, folder, mockApi, okResponse, ROOT_FOLDER_ID } from '@/test/mockApi';
import { renderRoute } from '@/test/renderRoute';

const SIGNED_OUT = { [`GET ${API_PATHS.me}`]: () => errorResponse(401, 'unauthorized') };

describe('SignInPage', () => {
	it('sends the person to the API, which redirects to the provider', async () => {
		mockApi(SIGNED_OUT);
		renderRoute(ROUTES.signIn);

		const link = await screen.findByRole('link', { name: i18n.t('signIn.action') });

		expect(link.getAttribute('href')).toBe(API_PATHS.signIn);
		expect(screen.queryByText(i18n.t('signIn.failed'))).toBeNull();
	});

	it('comes back to the page the person was opening, and never to another site', async () => {
		const folderPath = `/folders/${ROOT_FOLDER_ID}?preview=x`;

		mockApi(SIGNED_OUT);

		const { unmount } = renderRoute(folderPath);
		const link = await screen.findByRole('link', { name: i18n.t('signIn.action') });

		expect(link.getAttribute('href')).toBe(`${API_PATHS.signIn}?${new URLSearchParams({ [RETURN_TO_PARAM]: folderPath }).toString()}`);

		unmount();
		renderRoute(`${ROUTES.signIn}?${RETURN_TO_PARAM}=${encodeURIComponent('//evil.example')}`);

		expect((await screen.findByRole('link', { name: i18n.t('signIn.action') })).getAttribute('href')).toBe(API_PATHS.signIn);
	});

	it('explains that the last attempt failed', async () => {
		mockApi(SIGNED_OUT);
		renderRoute(`${ROUTES.signIn}?error=sign_in_failed`);

		const message = await screen.findByText(i18n.t('signIn.failed'));

		expect(message.getAttribute('role')).toBe('alert');
	});

	it('ignores an error value it does not know', async () => {
		mockApi(SIGNED_OUT);
		renderRoute(`${ROUTES.signIn}?error=<script>`);

		await screen.findByRole('heading', { level: 1, name: i18n.t('signIn.heading') });

		expect(screen.queryByText(i18n.t('signIn.failed'))).toBeNull();
	});

	it('takes someone already signed in to their files', async () => {
		mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${fillPath(API_PATHS.folderPath, { folderId: ROOT_FOLDER_ID })}`]: () => okResponse({ items: [folder(ROOT_FOLDER_ID, null, '')] }),
			[`GET ${fillPath(API_PATHS.folderChildren, { folderId: ROOT_FOLDER_ID })}`]: () => okResponse({ items: [], nextCursor: null, childCounts: {} }),
		});
		renderRoute(ROUTES.signIn);

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('folders.rootName') })).toBeDefined();
	});

	it('is where a signed-out person lands when opening a folder', async () => {
		mockApi(SIGNED_OUT);
		renderRoute(ROUTES.home);

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('signIn.heading') })).toBeDefined();
	});

	it('offers no demonstration where the server has none', async () => {
		mockApi({ ...SIGNED_OUT, [`GET ${API_PATHS.demo}`]: () => okResponse({ isAvailable: false }) });
		renderRoute(ROUTES.signIn);

		await screen.findByRole('link', { name: i18n.t('signIn.action') });

		expect(screen.queryByRole('button', { name: i18n.t('signIn.demo.action') })).toBeNull();
	});

	it('opens the shared demonstration and lands in its files, saying what the account is', async () => {
		const user = userEvent.setup();
		let isSignedIn = false;
		const demo = { ...ANA, email: 'demo@archeion.invalid', isDemo: true };
		const api = mockApi({
			[`GET ${API_PATHS.me}`]: () => (isSignedIn ? okResponse(demo) : errorResponse(401, 'unauthorized')),
			[`GET ${API_PATHS.demo}`]: () => okResponse({ isAvailable: true }),
			[`POST ${API_PATHS.demo}`]: () => {
				isSignedIn = true;

				return { status: 204, body: null };
			},
			[`GET ${fillPath(API_PATHS.folderPath, { folderId: ROOT_FOLDER_ID })}`]: () => okResponse({ items: [folder(ROOT_FOLDER_ID, null, '')] }),
			[`GET ${fillPath(API_PATHS.folderChildren, { folderId: ROOT_FOLDER_ID })}`]: () => okResponse({ items: [], nextCursor: null, childCounts: {} }),
		});

		renderRoute(ROUTES.signIn);
		await user.click(await screen.findByRole('button', { name: i18n.t('signIn.demo.action') }));

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('folders.rootName') })).toBeDefined();
		expect(api.requests.some((request) => request.method === 'POST' && request.path === API_PATHS.demo)).toBe(true);
		const statuses = await screen.findAllByRole('status');

		expect(statuses.some((status) => status.textContent?.includes(i18n.t('demo.notice')))).toBe(true);
	});

	it('has no automatically detectable accessibility violations', async () => {
		mockApi(SIGNED_OUT);
		renderRoute(`${ROUTES.signIn}?error=sign_in_failed`);

		await screen.findByText(i18n.t('signIn.failed'));
		await expectNoAxeViolations();
	});
});
