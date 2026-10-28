import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { STORAGE_KEYS } from '@/app/storageKeys';
import { LOCALES } from '@/i18n/i18n';
import { mockFetchFailure } from '@/test/mockFetch';
import { renderRoute } from '@/test/renderRoute';

const UNKNOWN_PATH = '/no-such-page';

describe('AppLayout', () => {
	it('makes the skip link the first Tab stop and points it at the main landmark', async () => {
		mockFetchFailure();
		renderRoute(UNKNOWN_PATH);

		const user = userEvent.setup();
		const skipLink = screen.getByRole('link', { name: i18n.t('layout.skipToContent') });

		await user.tab();

		expect(document.activeElement).toBe(skipLink);
		expect(skipLink.getAttribute('href')).toBe(`#${screen.getByRole('main').id}`);
	});

	it('moves focus to the new page heading after a navigation', async () => {
		mockFetchFailure();
		renderRoute(UNKNOWN_PATH);

		const user = userEvent.setup();

		await user.click(screen.getByRole('link', { name: i18n.t('notFound.backHome') }));

		const homeHeading = await screen.findByRole('heading', { level: 1, name: i18n.t('home.heading') });

		expect(document.activeElement).toBe(homeHeading);
	});

	it('keeps the browser focus on the first load', () => {
		mockFetchFailure();
		renderRoute(UNKNOWN_PATH);

		expect(document.activeElement).toBe(document.body);
	});

	it('switches the language, updates <html lang> and remembers the choice', async () => {
		mockFetchFailure();
		renderRoute(UNKNOWN_PATH);

		const user = userEvent.setup();

		await user.selectOptions(screen.getByLabelText(i18n.t('layout.languageLabel')), 'en');

		expect(await screen.findByRole('heading', { level: 1, name: LOCALES.en.notFound.heading })).toBeDefined();
		expect(document.documentElement.lang).toBe('en');
		expect(localStorage.getItem(STORAGE_KEYS.language)).toBe('en');
	});
});
