import { screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import { API_PATHS, fillPath, MIN_PASSWORD_LENGTH } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import {
	ANA,
	errorResponse,
	folder,
	mockApi,
	okResponse,
	ROOT_FOLDER_ID,
	type MockApi,
	type MockResponse,
} from '@/test/mockApi';
import { renderRoute } from '@/test/renderRoute';

const SIGNED_OUT = { [`GET ${API_PATHS.me}`]: () => errorResponse(401, 'unauthorized') };
const ACCEPTED: MockResponse = { status: 202, body: null };
const PASSWORD = 'correct horse battery staple';

function signUpApi(answer: () => MockResponse = () => ACCEPTED): MockApi {
	return mockApi({ ...SIGNED_OUT, [`POST ${API_PATHS.signUp}`]: answer });
}

function signUpBodies(api: MockApi): ReadonlyArray<unknown> {
	return api.requests
		.filter((request) => request.method === 'POST' && request.path === API_PATHS.signUp)
		.map((request) => request.body);
}

async function fillIn(user: UserEvent, email: string, password: string): Promise<void> {
	const emailField = await screen.findByLabelText(i18n.t('auth.email'));

	if (email !== '') {
		await user.type(emailField, email);
	}

	if (password !== '') {
		await user.type(screen.getByLabelText(i18n.t('auth.password')), password);
	}

	await user.click(screen.getByRole('button', { name: i18n.t('auth.signUp.action') }));
}

describe('SignUpPage', () => {
	it('sends the email, the password and the language, then asks to open the email', async () => {
		const user = userEvent.setup();
		const api = signUpApi();

		renderRoute(ROUTES.signUp);
		await fillIn(user, 'nova@example.com', PASSWORD);

		const heading = await screen.findByRole('heading', { level: 1, name: i18n.t('auth.signUp.sent.title') });

		expect(screen.getByText(i18n.t('auth.signUp.sent.text', { email: 'nova@example.com' }))).toBeDefined();
		await vi.waitFor(() => expect(document.activeElement).toBe(heading));
		expect(signUpBodies(api)).toEqual([
			{ email: 'nova@example.com', password: PASSWORD, language: i18n.resolvedLanguage },
		]);
	});

	it('sends the same again on "Send it again", with nothing typed twice', async () => {
		const user = userEvent.setup();
		const api = signUpApi();

		renderRoute(ROUTES.signUp);
		await fillIn(user, 'nova@example.com', PASSWORD);
		await user.click(await screen.findByRole('button', { name: i18n.t('auth.signUp.sent.resend') }));

		expect(await screen.findByText(i18n.t('auth.signUp.sent.resent'))).toBeDefined();
		expect(signUpBodies(api)).toHaveLength(2);
		expect(signUpBodies(api)[1]).toEqual(signUpBodies(api)[0]);
	});

	it('goes back to the form for another address, keeping the email and never the password', async () => {
		const user = userEvent.setup();

		signUpApi();
		renderRoute(ROUTES.signUp);
		await fillIn(user, 'nova@example.com', PASSWORD);
		await user.click(await screen.findByRole('button', { name: i18n.t('auth.signUp.sent.otherAddress') }));

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('auth.signUp.title') })).toBeDefined();
		expect(screen.getByLabelText(i18n.t('auth.email'))).toHaveProperty('value', 'nova@example.com');
		expect(screen.getByLabelText(i18n.t('auth.password'))).toHaveProperty('value', '');
	});

	it.each([
		['no email', '', PASSWORD, () => i18n.t('auth.emailProblems.missing')],
		['an email that is not one', 'nova@', PASSWORD, () => i18n.t('auth.emailProblems.invalid')],
		[
			'a short password',
			'nova@example.com',
			'short',
			() => i18n.t('auth.passwordProblems.tooShort', { min: MIN_PASSWORD_LENGTH }),
		],
	])('sends nothing with %s, and says so beside the field', async (_case, email, password, errorText) => {
		const user = userEvent.setup();
		const api = signUpApi();

		renderRoute(ROUTES.signUp);
		await fillIn(user, email, password);

		const error = await screen.findByText(errorText());
		const field = document.activeElement;

		expect(field?.getAttribute('aria-invalid')).toBe('true');
		expect(field?.getAttribute('aria-describedby')).toContain(error.id);
		expect(signUpBodies(api)).toEqual([]);
	});

	it('tells what a new password needs before anything goes wrong', async () => {
		signUpApi();
		renderRoute(ROUTES.signUp);

		const password = await screen.findByLabelText(i18n.t('auth.password'));
		const hint = screen.getByText(i18n.t('auth.passwordHint', { min: MIN_PASSWORD_LENGTH }));

		expect(password.getAttribute('aria-describedby')).toBe(hint.id);
		expect(password.getAttribute('autocomplete')).toBe('new-password');
	});

	it('says beside the password when the API finds it too easy to guess', async () => {
		const user = userEvent.setup();

		signUpApi(() => errorResponse(400, 'password_too_weak'));
		renderRoute(ROUTES.signUp);
		await fillIn(user, 'nova@example.com', 'password1234');

		expect(await screen.findByText(i18n.t('apiErrors.password_too_weak'))).toBeDefined();
		expect(screen.getByLabelText(i18n.t('auth.password')).getAttribute('aria-invalid')).toBe('true');
		expect(screen.getByRole('heading', { level: 1, name: i18n.t('auth.signUp.title') })).toBeDefined();
	});

	it('says why in a toast when it cannot send now, and keeps what was typed', async () => {
		const user = userEvent.setup();

		signUpApi(() => errorResponse(429, 'rate_limited'));
		renderRoute(ROUTES.signUp);
		await fillIn(user, 'nova@example.com', PASSWORD);

		expect(await screen.findByText(i18n.t('apiErrors.rate_limited'))).toBeDefined();
		expect(screen.getByLabelText(i18n.t('auth.email'))).toHaveProperty('value', 'nova@example.com');
	});

	it('leads back to signing in', async () => {
		signUpApi();
		renderRoute(ROUTES.signUp);

		expect((await screen.findByRole('link', { name: i18n.t('signIn.action') })).getAttribute('href')).toBe(
			ROUTES.signIn,
		);
	});

	it('takes someone already signed in to their files', async () => {
		mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${fillPath(API_PATHS.folderPath, { folderId: ROOT_FOLDER_ID })}`]: () =>
				okResponse({ items: [folder(ROOT_FOLDER_ID, null, '')] }),
			[`GET ${fillPath(API_PATHS.folderChildren, { folderId: ROOT_FOLDER_ID })}`]: () =>
				okResponse({ items: [], nextCursor: null, childCounts: {} }),
		});
		renderRoute(ROUTES.signUp);

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('folders.rootName') })).toBeDefined();
	});

	it('has no automatically detectable accessibility violations, in the form and once sent', async () => {
		const user = userEvent.setup();

		signUpApi();
		renderRoute(ROUTES.signUp);
		await fillIn(user, '', 'short');
		await screen.findByText(i18n.t('auth.emailProblems.missing'));
		await expectNoAxeViolations();

		await user.type(screen.getByLabelText(i18n.t('auth.email')), 'nova@example.com');
		await user.type(screen.getByLabelText(i18n.t('auth.password')), PASSWORD);
		await user.click(screen.getByRole('button', { name: i18n.t('auth.signUp.action') }));
		await screen.findByRole('heading', { level: 1, name: i18n.t('auth.signUp.sent.title') });
		await expectNoAxeViolations();
	});
});
