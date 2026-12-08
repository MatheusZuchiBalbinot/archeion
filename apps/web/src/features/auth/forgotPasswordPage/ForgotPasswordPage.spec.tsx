import { screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { errorResponse, mockApi, type MockApi, type MockResponse } from '@/test/mockApi';
import { renderRoute } from '@/test/renderRoute';

const SIGNED_OUT = { [`GET ${API_PATHS.me}`]: () => errorResponse(401, 'unauthorized') };
const ACCEPTED: MockResponse = { status: 202, body: null };

function forgotApi(answer: () => MockResponse = () => ACCEPTED): MockApi {
	return mockApi({ ...SIGNED_OUT, [`POST ${API_PATHS.passwordResetRequest}`]: answer });
}

function resetRequests(api: MockApi): ReadonlyArray<unknown> {
	return api.requests
		.filter((request) => request.method === 'POST' && request.path === API_PATHS.passwordResetRequest)
		.map((request) => request.body);
}

async function ask(user: UserEvent, email: string): Promise<void> {
	await user.type(await screen.findByLabelText(i18n.t('auth.email')), email);
	await user.click(screen.getByRole('button', { name: i18n.t('auth.forgotPassword.action') }));
}

describe('ForgotPasswordPage', () => {
	it('asks for a link for the address, and answers with an "if", never whether it has an account', async () => {
		const user = userEvent.setup();
		const api = forgotApi();

		renderRoute(ROUTES.forgotPassword);
		await ask(user, 'ana@example.com');

		const heading = await screen.findByRole('heading', { level: 1, name: i18n.t('auth.forgotPassword.sent.title') });

		expect(document.activeElement).toBe(heading);
		expect(screen.getByText(i18n.t('auth.forgotPassword.sent.text', { email: 'ana@example.com' }))).toBeDefined();
		expect(resetRequests(api)).toEqual([{ email: 'ana@example.com', language: i18n.resolvedLanguage }]);
	});

	it('sends nothing for an email that is not one', async () => {
		const user = userEvent.setup();
		const api = forgotApi();

		renderRoute(ROUTES.forgotPassword);
		await ask(user, 'ana');

		expect(await screen.findByText(i18n.t('auth.emailProblems.invalid'))).toBeDefined();
		expect(screen.getByLabelText(i18n.t('auth.email')).getAttribute('aria-invalid')).toBe('true');
		expect(resetRequests(api)).toEqual([]);
	});

	it('goes back to the form for another address', async () => {
		const user = userEvent.setup();

		forgotApi();
		renderRoute(ROUTES.forgotPassword);
		await ask(user, 'ana@example.com');
		await user.click(await screen.findByRole('button', { name: i18n.t('auth.forgotPassword.sent.otherAddress') }));

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('auth.forgotPassword.title') })).toBeDefined();
		expect(screen.getByLabelText(i18n.t('auth.email'))).toHaveProperty('value', 'ana@example.com');
	});

	it('says why in a toast when it cannot send now, and stays on the form', async () => {
		const user = userEvent.setup();

		forgotApi(() => errorResponse(429, 'rate_limited'));
		renderRoute(ROUTES.forgotPassword);
		await ask(user, 'ana@example.com');

		expect(await screen.findByText(i18n.t('apiErrors.rate_limited'))).toBeDefined();
		expect(screen.getByRole('heading', { level: 1, name: i18n.t('auth.forgotPassword.title') })).toBeDefined();
	});

	it('has no automatically detectable accessibility violations', async () => {
		const user = userEvent.setup();

		forgotApi();
		renderRoute(ROUTES.forgotPassword);
		await screen.findByLabelText(i18n.t('auth.email'));
		await expectNoAxeViolations();

		await ask(user, 'ana@example.com');
		await screen.findByRole('heading', { level: 1, name: i18n.t('auth.forgotPassword.sent.title') });
		await expectNoAxeViolations();
	});
});
