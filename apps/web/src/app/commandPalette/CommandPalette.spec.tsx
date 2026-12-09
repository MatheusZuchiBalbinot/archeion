import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { file, okResponse, ROOT_FOLDER_ID } from '@/test/mockApi';
import { mockDrive, WORK } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

describe('CommandPalette', () => {
	it('opens with Ctrl+K, filters as it is typed and goes where Enter says', async () => {
		mockDrive({ extraRoutes: { [`GET ${API_PATHS.trash}`]: () => okResponse({ items: [], nextCursor: null }) } });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await screen.findByRole('link', { name: 'Trabalho' });
		await user.keyboard('{Control>}k{/Control}');

		const palette = screen.getByRole('dialog', { name: i18n.t('palette.title') });

		await user.type(within(palette).getByLabelText(i18n.t('palette.label')), 'lixe');

		expect(
			within(palette)
				.getAllByRole('button')
				.map((button) => button.textContent),
		).toEqual([i18n.t('nav.trash')]);
		await user.keyboard('{Enter}');

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('trash.heading') })).toBeDefined();
	});

	it('finds folders by name through the search', async () => {
		const found = {
			items: [{ node: WORK, location: { id: WORK.parentId, name: '', isRoot: true }, sharedUntil: null }],
			nextCursor: null,
		};

		mockDrive({ extraRoutes: { [`GET ${API_PATHS.search}`]: () => okResponse(found) } });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await screen.findByRole('link', { name: 'Trabalho' });
		await user.keyboard('{Control>}k{/Control}');
		await user.type(screen.getByLabelText(i18n.t('palette.label')), 'trab');

		expect(
			await screen.findByRole('button', { name: i18n.t('palette.openFolder', { name: 'Trabalho' }) }),
		).toBeDefined();
	});

	it('offers every page of the sidebar and the account, accents or not', async () => {
		mockDrive();
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await screen.findByRole('link', { name: 'Trabalho' });
		await user.keyboard('{Control>}k{/Control}');

		const field = screen.getByLabelText(i18n.t('palette.label'));

		await user.type(field, 'docu');
		expect(screen.getByRole('button', { name: i18n.t('nav.documents') })).toBeDefined();
		await user.clear(field);
		await user.type(field, 'seguranca');
		expect(screen.getByRole('button', { name: i18n.t('account.title') })).toBeDefined();
	});

	it('has actions: creating a folder from the keyboard', async () => {
		mockDrive();
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await screen.findByRole('link', { name: 'Trabalho' });
		await user.keyboard('{Control>}k{/Control}');
		await user.type(screen.getByLabelText(i18n.t('palette.label')), 'criar uma pasta');
		await user.keyboard('{Enter}');

		expect(await screen.findByRole('dialog', { name: i18n.t('folders.nameDialog.createTitle') })).toBeDefined();
	});

	it('finds files too, which open in the preview', async () => {
		const notes = file('01900000-0000-7000-8000-000000000051', ROOT_FOLDER_ID, 'lembretes.txt', 12);
		const found = {
			items: [{ node: notes, location: { id: ROOT_FOLDER_ID, name: '', isRoot: true }, sharedUntil: null }],
			nextCursor: null,
		};

		mockDrive({ files: [notes], extraRoutes: { [`GET ${API_PATHS.search}`]: () => okResponse(found) } });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await screen.findByRole('link', { name: 'Trabalho' });
		await user.keyboard('{Control>}k{/Control}');
		await user.type(screen.getByLabelText(i18n.t('palette.label')), 'lembr');
		await user.click(
			await screen.findByRole('button', { name: i18n.t('palette.openFile', { name: 'lembretes.txt' }) }),
		);

		expect(await screen.findByRole('dialog', { name: 'lembretes.txt' })).toBeDefined();
	});
});
