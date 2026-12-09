import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import {
	ANA,
	errorResponse,
	mockApi,
	okResponse,
	type MockApi,
	type MockResponse,
	type MockRoutes,
} from '@/test/mockApi';
import { renderRoute } from '@/test/renderRoute';

const SIGNED_OUT: MockRoutes = { [`GET ${API_PATHS.me}`]: () => errorResponse(401, 'unauthorized') };
const TOKEN = 'a-link-token-of-the-suite';
const NEW_EMAIL = 'ana.nova@example.com';

function confirmApi(session: MockRoutes, answer: () => MockResponse = () => okResponse({ email: NEW_EMAIL })): MockApi {
	return mockApi({ ...session, [`POST ${API_PATHS.emailChangeConfirm}`]: answer });
}

function confirmations(api: MockApi): ReadonlyArray<unknown> {
	return api.requests
		.filter((request) => request.method === 'POST' && request.path === API_PATHS.emailChangeConfirm)
		.map((request) => request.body);
}

describe('ConfirmEmailPage', () => {
	it('waits for a click, and takes the token off the address', async () => {
		const api = confirmApi(SIGNED_OUT);
		const { router } = renderRoute(`${ROUTES.confirmEmail}#token=${TOKEN}`);

		await screen.findByRole('button', { name: i18n.t('auth.confirmEmail.action') });

		expect(router.state.location.hash).toBe('');
		expect(confirmations(api)).toEqual([]);
	});

	it('moves the account on the click, with the language of the notice to the old address, and lands on signing in', async () => {
		const user = userEvent.setup();
		const api = confirmApi(SIGNED_OUT);

		renderRoute(`${ROUTES.confirmEmail}#token=${TOKEN}`);
		await user.click(await screen.findByRole('button', { name: i18n.t('auth.confirmEmail.action') }));

		expect(await screen.findByText(i18n.t('signIn.notices.emailChanged'))).toBeDefined();
		expect(screen.getByLabelText(i18n.t('auth.email'))).toHaveProperty('value', NEW_EMAIL);
		expect(confirmations(api)).toEqual([{ token: TOKEN, language: i18n.resolvedLanguage }]);
	});

	it('takes a person signed in here back to the account, saying the new address', async () => {
		const user = userEvent.setup();

		confirmApi({ [`GET ${API_PATHS.me}`]: () => okResponse(ANA) });

		const { router } = renderRoute(`${ROUTES.confirmEmail}#token=${TOKEN}`);

		await user.click(await screen.findByRole('button', { name: i18n.t('auth.confirmEmail.action') }));

		expect(await screen.findByText(i18n.t('auth.confirmEmail.changed', { email: NEW_EMAIL }))).toBeDefined();
		await waitFor(() => expect(router.state.location.pathname).toBe(ROUTES.account));
	});

	it('says the link no longer works, and leads to the account to ask again', async () => {
		const user = userEvent.setup();

		confirmApi(SIGNED_OUT, () => errorResponse(400, 'account_link_invalid'));
		renderRoute(`${ROUTES.confirmEmail}#token=${TOKEN}`);
		await user.click(await screen.findByRole('button', { name: i18n.t('auth.confirmEmail.action') }));

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('auth.linkInvalid.title') })).toBeDefined();
		expect(screen.getByRole('link', { name: i18n.t('auth.confirmEmail.invalidAction') }).getAttribute('href')).toBe(
			ROUTES.account,
		);
	});

	it('says at once that a link without its token does not work', async () => {
		const api = confirmApi(SIGNED_OUT);

		renderRoute(ROUTES.confirmEmail);

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('auth.linkInvalid.title') })).toBeDefined();
		expect(confirmations(api)).toEqual([]);
	});

	it('has no automatically detectable accessibility violations', async () => {
		confirmApi(SIGNED_OUT);
		renderRoute(`${ROUTES.confirmEmail}#token=${TOKEN}`);

		await screen.findByRole('button', { name: i18n.t('auth.confirmEmail.action') });
		await expectNoAxeViolations();
	});
});
