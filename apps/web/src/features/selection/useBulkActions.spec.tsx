import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { okResponse } from '@/test/mockApi';
import { HOME, mockDrive, WORK } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

const BATCH_IDS = ['01900000-0000-7000-8000-0000000000aa', '01900000-0000-7000-8000-0000000000ab'];

describe('acting on several items at once', () => {
	it('sends the selection to the trash once when the button is clicked twice', async () => {
		const api = mockDrive({
			extraRoutes: { [`POST ${API_PATHS.nodesTrash}`]: () => okResponse({ batchIds: BATCH_IDS, revokedLinkCount: 0 }) },
		});

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('checkbox', { name: i18n.t('bulk.selectAll') }));
		// Both clicks land before the first answer, as a real double click does on a real network.
		await userEvent.setup({ delay: null }).dblClick(
			within(screen.getByRole('region', { name: i18n.t('bulk.label') })).getByRole('button', {
				name: i18n.t('bulk.trash'),
			}),
		);

		expect(await screen.findByText(i18n.t('bulk.toasts.trashed', { count: 2 }))).toBeDefined();
		expect(api.requests.filter((request) => request.path === API_PATHS.nodesTrash)).toHaveLength(1);
		expect(screen.getAllByText(i18n.t('bulk.toasts.trashed', { count: 2 }))).toHaveLength(1);
	});

	it('says how many links the selection sent to the trash ended', async () => {
		mockDrive({
			extraRoutes: { [`POST ${API_PATHS.nodesTrash}`]: () => okResponse({ batchIds: BATCH_IDS, revokedLinkCount: 3 }) },
		});
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('checkbox', { name: i18n.t('bulk.selectAll') }));
		await user.click(
			within(screen.getByRole('region', { name: i18n.t('bulk.label') })).getByRole('button', {
				name: i18n.t('bulk.trash'),
			}),
		);

		expect(
			await screen.findByText(
				`${i18n.t('bulk.toasts.trashed', { count: 2 })} ${i18n.t('trash.toasts.linksEnded', { count: 3 })}`,
			),
		).toBeDefined();
	});

	it('stars the selection in one request', async () => {
		const api = mockDrive({ extraRoutes: { [`POST ${API_PATHS.nodesStar}`]: () => okResponse({ items: [] }) } });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('checkbox', { name: i18n.t('bulk.selectAll') }));
		await user.click(
			within(screen.getByRole('region', { name: i18n.t('bulk.label') })).getByRole('button', {
				name: i18n.t('bulk.star'),
			}),
		);

		expect(await screen.findByText(i18n.t('bulk.toasts.starred', { count: 2 }))).toBeDefined();
		const starRequests = api.requests.filter((request) => request.path === API_PATHS.nodesStar);

		expect(starRequests.map((request) => request.body)).toEqual([{ nodeIds: [HOME.id, WORK.id], isStarred: true }]);
	});
});
