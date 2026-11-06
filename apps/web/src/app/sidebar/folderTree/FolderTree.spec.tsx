import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { folderRoute, ROUTES } from '@/constants/archeion';
import { HOME, mockDrive, WORK } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

function mainNav(): HTMLElement {
	return screen.getByRole('navigation', { name: i18n.t('nav.label') });
}

describe('FolderTree', () => {
	it('opens My files in the sidebar to show its folders, and closes it again', async () => {
		mockDrive();
		renderRoute(ROUTES.home);

		const user = userEvent.setup();
		const toggle = await screen.findByRole('button', { name: i18n.t('folderTree.toggle', { name: i18n.t('folders.rootName') }) });

		expect(toggle.getAttribute('aria-expanded')).toBe('false');
		await user.click(toggle);

		expect(toggle.getAttribute('aria-expanded')).toBe('true');
		expect(await within(mainNav()).findByRole('link', { name: 'Trabalho' })).toBeDefined();
		await user.click(toggle);
		expect(within(mainNav()).queryByRole('link', { name: 'Trabalho' })).toBeNull();
	});

	it('opens down to the folder on screen and marks it as the current page', async () => {
		mockDrive();
		renderRoute(folderRoute(WORK.id));

		const nav = await screen.findByRole('navigation', { name: i18n.t('nav.label') });
		const current = await within(nav).findByRole('link', { name: 'Trabalho' });

		expect(current.getAttribute('aria-current')).toBe('page');
		expect(within(mainNav()).getByRole('link', { name: 'Casa' }).getAttribute('href')).toBe(folderRoute(HOME.id));
	});
});
