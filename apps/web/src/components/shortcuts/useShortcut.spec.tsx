import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { ROUTES } from '@/constants/routes';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { mockDrive } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

describe('keyboard shortcuts', () => {
	it('goes to the search with "/" and starts a folder with "n", but not while typing', async () => {
		mockDrive();
		renderRoute(ROUTES.home);

		const user = userEvent.setup();
		const search = await screen.findByRole('searchbox', { name: i18n.t('search.label') });

		await screen.findByRole('link', { name: 'Trabalho' });
		await user.keyboard('/');
		expect(document.activeElement).toBe(search);

		await user.keyboard('n');
		expect(screen.queryByRole('dialog')).toBeNull();
		expect((search as HTMLInputElement).value).toBe('n');

		search.blur();
		await user.keyboard('n');
		expect(screen.getByRole('dialog', { name: i18n.t('folders.nameDialog.createTitle') })).toBeDefined();
	});

	it('lists the shortcuts with "?", where they can be turned off for good', async () => {
		mockDrive();
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await screen.findByRole('link', { name: 'Trabalho' });
		await user.keyboard('?');
		await user.click(screen.getByRole('switch', { name: i18n.t('shortcuts.enable') }));
		await user.click(screen.getByRole('button', { name: i18n.t('viewer.close') }));
		await user.keyboard('n');

		expect(screen.queryByRole('dialog')).toBeNull();
		expect(localStorage.getItem(STORAGE_KEYS.shortcuts)).toBe('off');
	});
});
