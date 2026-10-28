import { screen } from '@testing-library/react';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { ROUTES } from '@/app/routes';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { mockFetchFailure, mockFetchResponse } from '@/test/mockFetch';
import { renderRoute } from '@/test/renderRoute';

describe('HomePage', () => {
	it('announces the API version once the health check answers', async () => {
		mockFetchResponse(200, JSON.stringify({ status: 'ok', version: 'abc123' }));
		renderRoute(ROUTES.home);

		const message = await screen.findByText(i18n.t('home.apiHealth.ready', { version: 'abc123' }));

		expect(message).toBe(screen.getByRole('status'));
	});

	it('says the API is unavailable when the health check fails', async () => {
		mockFetchFailure();
		renderRoute(ROUTES.home);

		const message = await screen.findByText(i18n.t('home.apiHealth.unavailable'));

		expect(message).toBe(screen.getByRole('status'));
	});

	it('sets the page title and has a single h1', async () => {
		mockFetchFailure();
		renderRoute(ROUTES.home);

		await screen.findByText(i18n.t('home.apiHealth.unavailable'));

		expect(document.title).toBe(`${i18n.t('home.title')} · Archeion`);
		expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
	});

	it('has no automatically detectable accessibility violations', async () => {
		mockFetchResponse(200, JSON.stringify({ status: 'ok', version: 'abc123' }));
		renderRoute(ROUTES.home);

		await screen.findByText(i18n.t('home.apiHealth.ready', { version: 'abc123' }));

		await expectNoAxeViolations();
	});
});
