import { screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS, fillPath } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { okResponse, type MockRoutes } from '@/test/mockApi';
import { HOME, mockDrive } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';
import { pickRowAction } from '@/test/rowActions';

const BATCH_ID = '01900000-0000-7000-8000-0000000000aa';

describe('Undo in a toast', () => {
	it('sends one restore and says one thing when clicked twice', async () => {
		const routes: MockRoutes = {
			[`POST ${fillPath(API_PATHS.nodeTrash, { nodeId: HOME.id })}`]: () =>
				okResponse({ batchId: BATCH_ID, revokedLinkCount: 0 }),
			[`POST ${API_PATHS.trashRestore}`]: () => okResponse({ items: [], revokedLinkCount: 0 }),
		};
		const api = mockDrive({ extraRoutes: routes });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'Casa', i18n.t('folders.trash'));
		await user.dblClick(await screen.findByRole('button', { name: i18n.t('toast.undo') }));
		await screen.findByText(i18n.t('toast.undone'));
		await waitFor(() => expect(screen.queryByRole('button', { name: i18n.t('toast.undo') })).toBeNull());

		expect(api.requests.filter((request) => request.path === API_PATHS.trashRestore)).toHaveLength(1);
		expect(screen.queryByText(i18n.t('toast.undoFailed'))).toBeNull();
		expect(screen.getAllByText(i18n.t('toast.undone'))).toHaveLength(1);
	});

	it('says how many links the trash ended, and after undoing that they do not come back', async () => {
		const routes: MockRoutes = {
			[`POST ${fillPath(API_PATHS.nodeTrash, { nodeId: HOME.id })}`]: () =>
				okResponse({ batchId: BATCH_ID, revokedLinkCount: 2 }),
			[`POST ${API_PATHS.trashRestore}`]: () => okResponse({ items: [], revokedLinkCount: 2 }),
		};

		mockDrive({ extraRoutes: routes });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'Casa', i18n.t('folders.trash'));

		expect(
			await screen.findByText(
				`${i18n.t('trash.toasts.trashed', { name: 'Casa' })} ${i18n.t('trash.toasts.linksEnded', { count: 2 })}`,
			),
		).toBeDefined();
		await user.click(screen.getByRole('button', { name: i18n.t('toast.undo') }));

		expect(
			await screen.findByText(`${i18n.t('toast.undone')} ${i18n.t('trash.toasts.linksStayEnded', { count: 2 })}`),
		).toBeDefined();
	});
});
