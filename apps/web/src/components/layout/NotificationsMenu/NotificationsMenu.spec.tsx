import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import { API_PATHS, collectionIdSchema, fillApiPath, type NotificationList } from '@archeion/shared';

import { ROUTES } from '@/constants/routes';
import { file, okResponse } from '@/test/mockApi';
import { findRequest, HOME, mockDrive } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

const CONTRACT = file('01900000-0000-7000-8000-000000000061', HOME.id, 'contrato.pdf', 1536);
const IN_HOME = { id: HOME.id, name: 'Casa', isRoot: false };
const NOTIFICATIONS: NotificationList = {
	items: [
		{ kind: 'filesReceived', folder: IN_HOME, count: 2, at: new Date().toISOString(), isUnread: true },
		{ kind: 'uploadLinkEnding', folder: IN_HOME, filesReceived: 0, at: '2026-11-02T12:00:00.000Z', isUnread: false },
		{ kind: 'linkOpened', item: { node: CONTRACT, location: IN_HOME, sharedUntil: null }, count: 3, at: new Date().toISOString(), isUnread: true },
	],
	unreadCount: 2,
};
const COLLECTION_ID = '01900000-0000-7000-8000-0000000000c1';
const ALBUM_NOTICE: NotificationList = {
	items: [
		{
			kind: 'albumOpened',
			collection: { id: collectionIdSchema.parse(COLLECTION_ID), name: 'Viagem' },
			count: 4,
			at: new Date().toISOString(),
			isUnread: false,
		},
	],
	unreadCount: 0,
};

describe('NotificationsMenu', () => {
	it('says how many notices are new, marks them read on opening, and goes to the item picked', async () => {
		const routes = {
			[`GET ${API_PATHS.notifications}`]: () => okResponse(NOTIFICATIONS),
			[`POST ${API_PATHS.notificationsSeen}`]: () => ({ status: 204, body: null }),
		};
		const api = mockDrive({ files: [CONTRACT], extraRoutes: routes });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();
		// One bell only, the sidebar's on a wide screen.
		const bell = await screen.findByRole('button', { name: i18n.t('notifications.labelUnread', { count: 2 }) });

		await user.click(bell);

		const panel = document.getElementById(bell.getAttribute('aria-controls') ?? '');

		expect(panel).not.toBeNull();
		await vi.waitFor(() => expect(findRequest(api, 'POST', API_PATHS.notificationsSeen)).toBeDefined());
		expect(
			within(panel as HTMLElement).getByRole('button', { name: new RegExp(i18n.t('notifications.filesReceived', { folder: 'Casa', count: 2 })) }),
		).toBeDefined();
		expect(within(panel as HTMLElement).getByRole('button', { name: /O pedido de arquivos de Casa vence/ })).toBeDefined();

		await user.click(
			within(panel as HTMLElement).getByRole('button', { name: new RegExp(i18n.t('notifications.linkOpened', { name: 'contrato.pdf', count: 3 })) }),
		);

		expect(await screen.findByRole('heading', { level: 1, name: 'Casa' })).toBeDefined();
	});

	it('leads from an album opened to its collection', async () => {
		const collection = {
			id: COLLECTION_ID,
			name: 'Viagem',
			description: null,
			coverId: null,
			itemCount: 0,
			createdAt: new Date().toISOString(),
			updatedAt: new Date().toISOString(),
		};
		const routes = {
			[`GET ${API_PATHS.notifications}`]: () => okResponse(ALBUM_NOTICE),
			[`POST ${API_PATHS.notificationsSeen}`]: () => ({ status: 204, body: null }),
			[`GET ${API_PATHS.collections}`]: () => okResponse({ items: [collection] }),
			[`GET ${fillApiPath(API_PATHS.collectionItems, { collectionId: COLLECTION_ID })}`]: () => okResponse({ items: [], nextCursor: null }),
		};

		mockDrive({ extraRoutes: routes });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();
		const bell = await screen.findByRole('button', { name: i18n.t('notifications.label') });

		await user.click(bell);

		const panel = document.getElementById(bell.getAttribute('aria-controls') ?? '');

		await user.click(
			within(panel as HTMLElement).getByRole('button', { name: new RegExp(i18n.t('notifications.albumOpened', { name: 'Viagem', count: 4 })) }),
		);

		expect(await screen.findByRole('heading', { level: 1, name: 'Viagem' })).toBeDefined();
	});
});
