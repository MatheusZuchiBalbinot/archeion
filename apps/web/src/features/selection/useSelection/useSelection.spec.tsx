import { screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { okResponse, type MockRoutes } from '@/test/mockApi';
import { HOME, mockDrive } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

const BATCH_IDS = ['01900000-0000-7000-8000-0000000000ab'];

describe('the selection, after its items go to the trash', () => {
	it('is let go when Delete sends them, so Undo brings them back unselected', async () => {
		const routes: MockRoutes = {
			[`POST ${API_PATHS.nodesTrash}`]: () => okResponse({ batchIds: BATCH_IDS, revokedLinkCount: 0 }),
			[`POST ${API_PATHS.trashRestore}`]: () => okResponse({ items: [], revokedLinkCount: 0 }),
		};

		mockDrive({ extraRoutes: routes });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();
		const home = await screen.findByRole('link', { name: HOME.name });

		within(screen.getByRole('table')).getByRole('link', { name: HOME.name }).focus();
		await user.keyboard('x');
		await user.keyboard('{ArrowDown}');
		await user.keyboard('x');

		expect(screen.getByRole('region', { name: i18n.t('bulk.label') })).toBeDefined();
		home.focus();
		await user.keyboard('{Delete}');
		await user.click(await screen.findByRole('button', { name: i18n.t('toast.undo') }));
		await screen.findByText(i18n.t('toast.undone'));

		await waitFor(() => expect(screen.queryByRole('region', { name: i18n.t('bulk.label') })).toBeNull());
		expect(
			(screen.getByRole('checkbox', { name: i18n.t('bulk.select', { name: HOME.name }) }) as HTMLInputElement).checked,
		).toBe(false);
	});
});
