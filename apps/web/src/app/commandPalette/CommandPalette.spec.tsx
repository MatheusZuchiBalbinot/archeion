import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { okResponse } from '@/test/mockApi';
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
		const found = { items: [{ node: WORK, location: { id: WORK.parentId, name: '', isRoot: true }, sharedUntil: null }], nextCursor: null };

		mockDrive({ extraRoutes: { [`GET ${API_PATHS.search}`]: () => okResponse(found) } });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await screen.findByRole('link', { name: 'Trabalho' });
		await user.keyboard('{Control>}k{/Control}');
		await user.type(screen.getByLabelText(i18n.t('palette.label')), 'trab');

		expect(await screen.findByRole('button', { name: i18n.t('palette.openFolder', { name: 'Trabalho' }) })).toBeDefined();
	});
});
