import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { errorResponse, mockApi, okResponse, type MockApi, type MockResponse } from '@/test/mockApi';
import { renderRoute } from '@/test/renderRoute';

const SIGNED_OUT = { [`GET ${API_PATHS.me}`]: () => errorResponse(401, 'unauthorized') };
const TOKEN = 'a-link-token-of-the-suite';

function verifyApi(answer: () => MockResponse = () => okResponse({ email: 'nova@example.com' })): MockApi {
	return mockApi({ ...SIGNED_OUT, [`POST ${API_PATHS.emailVerification}`]: answer });
}

function confirmations(api: MockApi): ReadonlyArray<unknown> {
	return api.requests
		.filter((request) => request.method === 'POST' && request.path === API_PATHS.emailVerification)
		.map((request) => request.body);
}

describe('VerifyEmailPage', () => {
	it('waits for a click, so a mail scanner opening the link uses nothing up, and takes the token off the address', async () => {
		const api = verifyApi();
		const { router } = renderRoute(`${ROUTES.verifyEmail}#token=${TOKEN}`);

		expect(await screen.findByRole('button', { name: i18n.t('auth.verifyEmail.action') })).toBeDefined();
		expect(router.state.location.hash).toBe('');
		expect(confirmations(api)).toEqual([]);
	});

	it('confirms the address on the click, and lands on signing in with the email filled in', async () => {
		const user = userEvent.setup();
		const api = verifyApi();

		renderRoute(`${ROUTES.verifyEmail}#token=${TOKEN}`);
		await user.click(await screen.findByRole('button', { name: i18n.t('auth.verifyEmail.action') }));

		expect(await screen.findByText(i18n.t('signIn.notices.emailConfirmed'))).toBeDefined();
		expect(screen.getByLabelText(i18n.t('auth.email'))).toHaveProperty('value', 'nova@example.com');
		expect(confirmations(api)).toEqual([{ token: TOKEN }]);
	});

	it('says the link no longer works, and leads to signing up again', async () => {
		const user = userEvent.setup();

		verifyApi(() => errorResponse(400, 'account_link_invalid'));
		renderRoute(`${ROUTES.verifyEmail}#token=${TOKEN}`);
		await user.click(await screen.findByRole('button', { name: i18n.t('auth.verifyEmail.action') }));

		const heading = await screen.findByRole('heading', { level: 1, name: i18n.t('auth.linkInvalid.title') });

		expect(document.activeElement).toBe(heading);
		expect(screen.getByRole('link', { name: i18n.t('auth.verifyEmail.invalidAction') }).getAttribute('href')).toBe(
			ROUTES.signUp,
		);
		expect(screen.getByRole('link', { name: i18n.t('auth.backToSignIn') }).getAttribute('href')).toBe(ROUTES.signIn);
	});

	it('says at once that a link without its token does not work, and asks nothing', async () => {
		const api = verifyApi();

		renderRoute(ROUTES.verifyEmail);

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('auth.linkInvalid.title') })).toBeDefined();
		expect(confirmations(api)).toEqual([]);
	});

	it('keeps the button for another try when the failure is not the link’s', async () => {
		const user = userEvent.setup();

		verifyApi(() => errorResponse(429, 'rate_limited'));
		renderRoute(`${ROUTES.verifyEmail}#token=${TOKEN}`);

		const button = await screen.findByRole('button', { name: i18n.t('auth.verifyEmail.action') });

		await user.click(button);

		expect(await screen.findByText(i18n.t('apiErrors.rate_limited'))).toBeDefined();
		expect(screen.getByRole('button', { name: i18n.t('auth.verifyEmail.action') })).toBeDefined();
	});

	it('has no automatically detectable accessibility violations', async () => {
		verifyApi();
		renderRoute(`${ROUTES.verifyEmail}#token=${TOKEN}`);

		await screen.findByRole('button', { name: i18n.t('auth.verifyEmail.action') });
		await expectNoAxeViolations();
	});
});
