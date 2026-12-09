import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import type { ReactElement } from 'react';
import { createMemoryRouter, Outlet } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { describe, expect, it, vi } from 'vitest';

import { API_PATHS } from '@archeion/shared';

import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { mockApi } from '@/test/mockApi';

import AppErrorPage from './AppErrorPage';

function renderFailing(error: unknown): void {
	function Failing(): ReactElement {
		throw error;
	}

	// In the app the page sits in the layout's main landmark.
	function Layout(): ReactElement {
		return (
			<main>
				<Outlet />
			</main>
		);
	}

	const router = createMemoryRouter([
		{ Component: Layout, children: [{ path: '/', Component: Failing, ErrorBoundary: AppErrorPage }] },
	]);

	render(<RouterProvider router={router} />);
}

describe('AppErrorPage', () => {
	it('says the app tripped, that the files are safe, and folds the error message away', async () => {
		// React reports the error it caught; the page is what matters here.
		vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const api = mockApi({ [`POST ${API_PATHS.clientErrors}`]: () => ({ status: 204, body: null }) });

		renderFailing(new ReferenceError('variant is not defined'));

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('appError.unexpected.heading') })).toBeDefined();
		expect(screen.getByText(i18n.t('appError.unexpected.description'))).toBeDefined();
		expect(screen.getByRole('button', { name: i18n.t('appError.tryAgain') })).toBeDefined();
		expect(screen.getByRole('link', { name: i18n.t('notFound.backHome') })).toBeDefined();
		expect(screen.getByText('ReferenceError: variant is not defined').closest('details')?.open).toBe(false);
		// Told to the API once, by its message only.
		await vi.waitFor(() =>
			expect(api.requests.filter((request) => request.path === API_PATHS.clientErrors)).toHaveLength(1),
		);
		expect(api.requests.find((request) => request.path === API_PATHS.clientErrors)?.body).toEqual({
			message: 'ReferenceError: variant is not defined',
		});
		await expectNoAxeViolations();
	});

	it('asks for a reload when a new version left the page’s code behind', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const reload = vi.fn();

		// jsdom's reload cannot be replaced: a plain location in its place (the router here keeps its own).
		vi.stubGlobal('location', { href: window.location.href, origin: window.location.origin, reload });

		const api = mockApi({});

		renderFailing(new TypeError('Failed to fetch dynamically imported module: /assets/PhotosPage-1a2b.js'));

		const user = userEvent.setup();

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('appError.newVersion.heading') })).toBeDefined();
		await user.click(screen.getByRole('button', { name: i18n.t('appError.reload') }));
		expect(reload).toHaveBeenCalledOnce();
		// A new version is no fault to report.
		expect(api.requests).toEqual([]);
	});
});
