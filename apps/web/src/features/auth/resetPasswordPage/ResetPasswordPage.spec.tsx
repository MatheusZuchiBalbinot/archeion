import { screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import { API_PATHS, MIN_PASSWORD_LENGTH } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { errorResponse, mockApi, okResponse, type MockApi, type MockResponse } from '@/test/mockApi';
import { renderRoute } from '@/test/renderRoute';

const SIGNED_OUT = { [`GET ${API_PATHS.me}`]: () => errorResponse(401, 'unauthorized') };
const TOKEN = 'a-link-token-of-the-suite';
const NEW_PASSWORD = 'a much better passphrase';

function resetApi(answer: () => MockResponse = () => okResponse({ email: 'ana@example.com' })): MockApi {
	return mockApi({ ...SIGNED_OUT, [`POST ${API_PATHS.passwordReset}`]: answer });
}

function resets(api: MockApi): ReadonlyArray<unknown> {
	return api.requests
		.filter((request) => request.method === 'POST' && request.path === API_PATHS.passwordReset)
		.map((request) => request.body);
}

async function choose(user: UserEvent, password: string): Promise<void> {
	await user.type(await screen.findByLabelText(i18n.t('auth.newPassword')), password);
	await user.click(screen.getByRole('button', { name: i18n.t('auth.resetPassword.action') }));
}

describe('ResetPasswordPage', () => {
	it('takes the token off the address and sends nothing before the new password', async () => {
		const api = resetApi();
		const { router } = renderRoute(`${ROUTES.resetPassword}#token=${TOKEN}`);

		await screen.findByLabelText(i18n.t('auth.newPassword'));

		expect(router.state.location.hash).toBe('');
		expect(resets(api)).toEqual([]);
	});

	it('saves the new password with the link’s token, and lands on signing in with the email filled in', async () => {
		const user = userEvent.setup();
		const api = resetApi();

		renderRoute(`${ROUTES.resetPassword}#token=${TOKEN}`);
		await choose(user, NEW_PASSWORD);

		expect(await screen.findByText(i18n.t('signIn.notices.passwordReset'))).toBeDefined();
		expect(screen.getByLabelText(i18n.t('auth.email'))).toHaveProperty('value', 'ana@example.com');
		expect(resets(api)).toEqual([{ token: TOKEN, password: NEW_PASSWORD, language: 'pt-BR' }]);
	});

	it('sends nothing with a password too short, and says so beside it', async () => {
		const user = userEvent.setup();
		const api = resetApi();

		renderRoute(`${ROUTES.resetPassword}#token=${TOKEN}`);
		await choose(user, 'short');

		expect(
			await screen.findByText(i18n.t('auth.passwordProblems.tooShort', { min: MIN_PASSWORD_LENGTH })),
		).toBeDefined();
		expect(document.activeElement?.getAttribute('aria-invalid')).toBe('true');
		expect(resets(api)).toEqual([]);
	});

	it('says beside the field when the API finds the password too easy to guess', async () => {
		const user = userEvent.setup();

		resetApi(() => errorResponse(400, 'password_too_weak'));
		renderRoute(`${ROUTES.resetPassword}#token=${TOKEN}`);
		await choose(user, 'password1234');

		expect(await screen.findByText(i18n.t('apiErrors.password_too_weak'))).toBeDefined();
		expect(screen.getByLabelText(i18n.t('auth.newPassword')).getAttribute('aria-invalid')).toBe('true');
	});

	it('says the link no longer works, and leads to asking for another', async () => {
		const user = userEvent.setup();

		resetApi(() => errorResponse(400, 'account_link_invalid'));
		renderRoute(`${ROUTES.resetPassword}#token=${TOKEN}`);
		await choose(user, NEW_PASSWORD);

		const heading = await screen.findByRole('heading', { level: 1, name: i18n.t('auth.linkInvalid.title') });

		await vi.waitFor(() => expect(document.activeElement).toBe(heading));
		expect(screen.getByRole('link', { name: i18n.t('auth.resetPassword.invalidAction') }).getAttribute('href')).toBe(
			ROUTES.forgotPassword,
		);
	});

	it('says at once that a link without its token does not work', async () => {
		resetApi();
		renderRoute(ROUTES.resetPassword);

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('auth.linkInvalid.title') })).toBeDefined();
		expect(screen.queryByLabelText(i18n.t('auth.newPassword'))).toBeNull();
	});

	it('has no automatically detectable accessibility violations', async () => {
		resetApi();
		renderRoute(`${ROUTES.resetPassword}#token=${TOKEN}`);

		await screen.findByLabelText(i18n.t('auth.newPassword'));
		await expectNoAxeViolations();
	});
});
