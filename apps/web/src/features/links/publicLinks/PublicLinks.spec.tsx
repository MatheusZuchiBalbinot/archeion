import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS, fillPath, type ActiveLinks } from '@archeion/shared';

import { ROUTES, SHARE_LINK_EXTENSION_SECONDS } from '@/constants/archeion';
import { okResponse, type MockRoutes } from '@/test/mockApi';
import { HOME, mockDrive } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

const DAY_MS = 86_400_000;
const SOON = new Date(Date.now() + DAY_MS).toISOString();
const LATER = new Date(Date.now() + 20 * DAY_MS).toISOString();
const SHARE_SOON = '01900000-0000-7000-8000-0000000000a1';
const SHARE_LATER = '01900000-0000-7000-8000-0000000000a2';
const UPLOAD_LINK = '01900000-0000-7000-8000-0000000000a3';
const ALBUM_LINK = '01900000-0000-7000-8000-0000000000a4';
const COLLECTION = '01900000-0000-7000-8000-0000000000a5';
const FILE = '01900000-0000-7000-8000-0000000000a6';
const FOLDER_LINK = '01900000-0000-7000-8000-0000000000a7';
const SHARED_FOLDER = '01900000-0000-7000-8000-0000000000a8';

const LINKS = {
	shares: [
		{
			id: SHARE_SOON,
			file: { id: FILE, name: 'aluguel.pdf' },
			accessCount: 3,
			maxAccesses: 10,
			expiresAt: SOON,
			hasPassword: true,
		},
		{
			id: SHARE_LATER,
			file: { id: FILE, name: 'contrato.pdf' },
			accessCount: 1,
			maxAccesses: null,
			expiresAt: LATER,
			hasPassword: false,
		},
	],
	uploadLinks: [
		{
			id: UPLOAD_LINK,
			folder: { id: HOME.id, name: HOME.name, isRoot: false },
			filesReceived: 2,
			maxFiles: 20,
			expiresAt: LATER,
			hasPassword: false,
		},
	],
	albums: [
		{
			id: ALBUM_LINK,
			collection: { id: COLLECTION, name: 'Viagem' },
			accessCount: 5,
			expiresAt: LATER,
			hasPassword: false,
		},
	],
	folderLinks: [
		{
			id: FOLDER_LINK,
			folder: { id: SHARED_FOLDER, name: 'Fotos da festa', isRoot: false },
			accessCount: 4,
			expiresAt: LATER,
			hasPassword: true,
		},
	],
};

function mockShared(links: ActiveLinks | typeof LINKS, extraRoutes: MockRoutes = {}): ReturnType<typeof mockDrive> {
	const routes: MockRoutes = {
		[`GET ${API_PATHS.shared}`]: () => okResponse({ items: [], nextCursor: null }),
		[`GET ${API_PATHS.sharedSummary}`]: () => okResponse({ items: 0, expiringSoon: 0 }),
		[`GET ${API_PATHS.activeLinks}`]: () => okResponse(links),
		...extraRoutes,
	};

	return mockDrive({ extraRoutes: routes });
}

describe('PublicLinks', () => {
	it('shows every kind of working link with what it did so far', async () => {
		mockShared(LINKS);
		renderRoute(ROUTES.shared);

		const requests = await screen.findByRole('region', { name: i18n.t('sharedView.links.groups.uploadLinks') });
		const albums = screen.getByRole('region', { name: i18n.t('sharedView.links.groups.albums') });

		expect(screen.getByText(i18n.t('shares.dialog.accessesOf', { count: 3, limit: 10 }))).toBeDefined();
		expect(within(requests).getByRole('link', { name: HOME.name })).toBeDefined();
		expect(within(requests).getByText(i18n.t('uploadLinks.dialog.received', { count: 2, limit: 20 }))).toBeDefined();
		expect(within(albums).getByRole('link', { name: 'Viagem' })).toBeDefined();

		const folders = screen.getByRole('region', { name: i18n.t('sharedView.links.groups.folderLinks') });

		expect(within(folders).getByRole('link', { name: 'Fotos da festa' })).toBeDefined();
		expect(within(folders).getByText(i18n.t('folderLinks.dialog.opened', { count: 4 }))).toBeDefined();
	});

	it('offers more time only to a file link that ends soon, at the same address', async () => {
		const api = mockShared(LINKS, {
			[`POST ${fillPath(API_PATHS.shareLinkExtend, { linkId: SHARE_SOON })}`]: () =>
				okResponse({
					id: SHARE_SOON,
					expiresAt: LATER,
					createdAt: SOON,
					hasPassword: true,
					maxAccesses: 10,
					accessCount: 3,
					lastAccessedAt: null,
				}),
		});

		renderRoute(ROUTES.shared);
		await userEvent.click(
			await screen.findByRole('button', { name: i18n.t('sharedView.links.extendLabel', { name: 'aluguel.pdf' }) }),
		);

		expect(
			screen.queryByRole('button', { name: i18n.t('sharedView.links.extendLabel', { name: 'contrato.pdf' }) }),
		).toBeNull();
		await waitFor(() =>
			expect(api.requests.find((request) => request.path.endsWith('/extend'))?.body).toEqual({
				expiresInSeconds: SHARE_LINK_EXTENSION_SECONDS,
			}),
		);
	});

	it('revokes a file request after asking, through its own route', async () => {
		const revokePath = fillPath(API_PATHS.uploadLinkRevoke, { linkId: UPLOAD_LINK });
		const api = mockShared(LINKS, { [`POST ${revokePath}`]: () => ({ status: 204, body: null }) });

		renderRoute(ROUTES.shared);
		await userEvent.click(
			await screen.findByRole('button', { name: i18n.t('sharedView.links.revokeLabel', { name: HOME.name }) }),
		);
		await userEvent.click(screen.getByRole('button', { name: i18n.t('shares.revokeConfirm.confirm') }));

		await waitFor(() => expect(api.requests.some((request) => request.path === revokePath)).toBe(true));
	});

	it('revokes a folder link after asking, through its own route', async () => {
		const revokePath = fillPath(API_PATHS.folderLinkRevoke, { linkId: FOLDER_LINK });
		const api = mockShared(LINKS, { [`POST ${revokePath}`]: () => ({ status: 204, body: null }) });

		renderRoute(ROUTES.shared);
		await userEvent.click(
			await screen.findByRole('button', { name: i18n.t('sharedView.links.revokeLabel', { name: 'Fotos da festa' }) }),
		);

		await userEvent.click(screen.getByRole('button', { name: i18n.t('shares.revokeConfirm.confirm') }));

		await waitFor(() => expect(api.requests.some((request) => request.path === revokePath)).toBe(true));
	});

	it('shows nothing while nothing is public', async () => {
		mockShared({ shares: [], uploadLinks: [], albums: [], folderLinks: [] });
		renderRoute(ROUTES.shared);

		expect(await screen.findByText(i18n.t('sharedView.empty'))).toBeDefined();
		expect(screen.queryByRole('heading', { name: i18n.t('sharedView.links.heading') })).toBeNull();
	});
});
