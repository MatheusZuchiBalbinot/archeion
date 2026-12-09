import { screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS, RETURN_TO_PARAM } from '@archeion/shared';

import { confirmPasswordRoute, ROUTES } from '@/constants/archeion';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { ANA, errorResponse, mockApi, okResponse, type MockApi, type MockResponse } from '@/test/mockApi';
import { renderRoute } from '@/test/renderRoute';

const NO_CONTENT: MockResponse = { status: 204, body: null };

function reauthenticationApi(answer: () => MockResponse = () => NO_CONTENT): MockApi {
	return mockApi({ [`GET ${API_PATHS.me}`]: () => okResponse(ANA), [`POST ${API_PATHS.reauthenticate}`]: answer });
}

function tries(api: MockApi): ReadonlyArray<unknown> {
	return api.requests
		.filter((request) => request.method === 'POST' && request.path === API_PATHS.reauthenticate)
		.map((request) => request.body);
}

async function confirm(user: UserEvent, password: string): Promise<void> {
	const field = await screen.findByLabelText(i18n.t('auth.password'));

	if (password !== '') {
		await user.type(field, password);
	}

	await user.click(screen.getByRole('button', { name: i18n.t('auth.confirmPassword.action') }));
}

describe('ConfirmPasswordPage', () => {
	it('names the account, and gives the password manager its username without showing it', async () => {
		reauthenticationApi();
		renderRoute(confirmPasswordRoute(ROUTES.trash));

		expect(await screen.findByText(i18n.t('auth.confirmPassword.lead', { email: ANA.email }))).toBeDefined();
		expect(screen.getByLabelText(i18n.t('auth.password')).getAttribute('autocomplete')).toBe('current-password');
		expect(screen.queryByRole('textbox')).toBeNull();
	});

	it('goes back to the page that asked once the password is right', async () => {
		const user = userEvent.setup();
		const api = reauthenticationApi();
		const { router } = renderRoute(confirmPasswordRoute(`${ROUTES.account}?from=menu`));

		await confirm(user, 'the password');

		await waitFor(() =>
			expect(`${router.state.location.pathname}${router.state.location.search}`).toBe(`${ROUTES.account}?from=menu`),
		);
		expect(await screen.findByText(i18n.t('auth.confirmPassword.confirmed'))).toBeDefined();
		expect(tries(api)).toEqual([{ password: 'the password' }]);
	});

	it('goes to the account, never to another site, whatever the address says', async () => {
		const user = userEvent.setup();

		reauthenticationApi();

		const { router } = renderRoute(
			`${ROUTES.confirmPassword}?${RETURN_TO_PARAM}=${encodeURIComponent('https://evil.example')}`,
		);

		await confirm(user, 'the password');

		await waitFor(() => expect(router.state.location.pathname).toBe(ROUTES.account));
	});

	it('says the password is wrong beside the field, empties it and keeps the focus there', async () => {
		const user = userEvent.setup();

		reauthenticationApi(() => errorResponse(401, 'invalid_credentials'));
		renderRoute(confirmPasswordRoute(ROUTES.account));
		await confirm(user, 'not it');

		const field = screen.getByLabelText(i18n.t('auth.password'));

		expect(await screen.findByText(i18n.t('auth.confirmPassword.wrong'))).toBeDefined();
		expect(field).toHaveProperty('value', '');
		expect(field.getAttribute('aria-invalid')).toBe('true');
		expect(document.activeElement).toBe(field);
	});

	it('sends nothing without a password', async () => {
		const user = userEvent.setup();
		const api = reauthenticationApi();

		renderRoute(confirmPasswordRoute(ROUTES.account));
		await confirm(user, '');

		expect(await screen.findByText(i18n.t('auth.passwordMissing'))).toBeDefined();
		expect(tries(api)).toEqual([]);
	});

	it('says why in a toast when there were too many tries', async () => {
		const user = userEvent.setup();

		reauthenticationApi(() => errorResponse(429, 'rate_limited'));
		renderRoute(confirmPasswordRoute(ROUTES.account));
		await confirm(user, 'the password');

		expect(await screen.findByText(i18n.t('apiErrors.rate_limited'))).toBeDefined();
	});

	it('cancels back to the page that asked', async () => {
		reauthenticationApi();
		renderRoute(confirmPasswordRoute(ROUTES.trash));

		expect(
			(await screen.findByRole('link', { name: i18n.t('auth.confirmPassword.cancel') })).getAttribute('href'),
		).toBe(ROUTES.trash);
	});

	it('is only for a signed-in person', async () => {
		mockApi({ [`GET ${API_PATHS.me}`]: () => errorResponse(401, 'unauthorized') });
		renderRoute(confirmPasswordRoute(ROUTES.account));

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('signIn.heading') })).toBeDefined();
	});

	it('has no automatically detectable accessibility violations', async () => {
		reauthenticationApi();
		renderRoute(confirmPasswordRoute(ROUTES.account));

		await screen.findByLabelText(i18n.t('auth.password'));
		await expectNoAxeViolations();
	});
});
