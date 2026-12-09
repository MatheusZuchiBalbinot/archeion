import { screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS, fillPath, RETURN_TO_PARAM, type MeResponse } from '@archeion/shared';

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
	type MockRoutes,
} from '@/test/mockApi';
import { renderRoute } from '@/test/renderRoute';

import type { SignInArrival } from '../domain/signInArrival';

const SIGNED_OUT = { [`GET ${API_PATHS.me}`]: () => errorResponse(401, 'unauthorized') };
const NO_CONTENT: MockResponse = { status: 204, body: null };
const PASSWORD = 'correct horse battery staple';
const DRIVE: MockRoutes = {
	[`GET ${fillPath(API_PATHS.folderPath, { folderId: ROOT_FOLDER_ID })}`]: () =>
		okResponse({ items: [folder(ROOT_FOLDER_ID, null, '')] }),
	[`GET ${fillPath(API_PATHS.folderChildren, { folderId: ROOT_FOLDER_ID })}`]: () =>
		okResponse({ items: [], nextCursor: null, childCounts: {} }),
};

// The API as it answers a sign-in: the session exists once the right password went, not before.
function signInApi(answer: () => MockResponse = () => NO_CONTENT, me: MeResponse = ANA): MockApi {
	let isSignedIn = false;

	return mockApi({
		...DRIVE,
		[`GET ${API_PATHS.me}`]: () => (isSignedIn ? okResponse(me) : errorResponse(401, 'unauthorized')),
		[`POST ${API_PATHS.signIn}`]: () => {
			const response = answer();

			isSignedIn = response.status === NO_CONTENT.status;

			return response;
		},
	});
}

async function fillIn(user: UserEvent, email: string, password: string): Promise<void> {
	const emailField = await screen.findByLabelText(i18n.t('auth.email'));

	if (email !== '') {
		await user.type(emailField, email);
	}

	if (password !== '') {
		await user.type(screen.getByLabelText(i18n.t('auth.password')), password);
	}

	await user.click(screen.getByRole('button', { name: i18n.t('signIn.action') }));
}

function signInRequests(api: MockApi): ReadonlyArray<unknown> {
	return api.requests
		.filter((request) => request.method === 'POST' && request.path === API_PATHS.signIn)
		.map((request) => request.body);
}

describe('SignInPage', () => {
	it('signs in with the email and the password, and lands in the files', async () => {
		const user = userEvent.setup();
		const api = signInApi();

		renderRoute(ROUTES.signIn);
		await fillIn(user, ' ana@example.com ', PASSWORD);

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('folders.rootName') })).toBeDefined();
		expect(signInRequests(api)).toEqual([{ email: 'ana@example.com', password: PASSWORD }]);
	});

	it('says the email or the password is wrong, without telling which, and asks for the password again', async () => {
		const user = userEvent.setup();

		signInApi(() => errorResponse(401, 'invalid_credentials'));
		renderRoute(ROUTES.signIn);
		await fillIn(user, 'ana@example.com', 'not the password');

		const failure = await screen.findByText(i18n.t('signIn.wrongCredentials'));
		const password = screen.getByLabelText(i18n.t('auth.password'));

		expect(failure.getAttribute('role')).toBe('alert');
		expect(password).toHaveProperty('value', '');
		expect(document.activeElement).toBe(password);
		expect(screen.getByLabelText(i18n.t('auth.email'))).toHaveProperty('value', 'ana@example.com');
	});

	it('says why it cannot try now when there were too many tries', async () => {
		const user = userEvent.setup();

		signInApi(() => errorResponse(429, 'rate_limited'));
		renderRoute(ROUTES.signIn);
		await fillIn(user, 'ana@example.com', PASSWORD);

		expect((await screen.findByText(i18n.t('apiErrors.rate_limited'))).getAttribute('role')).toBe('alert');
	});

	it.each([
		['no email', '', PASSWORD, () => i18n.t('auth.emailProblems.missing')],
		['an email that is not one', 'ana-at-example.com', PASSWORD, () => i18n.t('auth.emailProblems.invalid')],
		['no password', 'ana@example.com', '', () => i18n.t('auth.passwordMissing')],
	])('sends nothing with %s, and says so beside the field', async (_case, email, password, errorText) => {
		const user = userEvent.setup();
		const api = signInApi();

		renderRoute(ROUTES.signIn);
		await fillIn(user, email, password);

		const error = await screen.findByText(errorText());
		const field = document.activeElement;

		expect(field?.getAttribute('aria-invalid')).toBe('true');
		expect(field?.getAttribute('aria-describedby')).toContain(error.id);
		expect(signInRequests(api)).toEqual([]);
	});

	it('comes back to the page the person was opening', async () => {
		const user = userEvent.setup();
		const folderPath = fillPath(ROUTES.folder, { folderId: ROOT_FOLDER_ID });

		signInApi();

		const { router } = renderRoute(
			`${ROUTES.signIn}?${new URLSearchParams({ [RETURN_TO_PARAM]: folderPath }).toString()}`,
		);

		await fillIn(user, 'ana@example.com', PASSWORD);

		await waitFor(() => expect(router.state.location.pathname).toBe(folderPath));
	});

	it('never goes back to another site, whatever the address says', async () => {
		const user = userEvent.setup();

		signInApi();

		const { router } = renderRoute(`${ROUTES.signIn}?${RETURN_TO_PARAM}=${encodeURIComponent('//evil.example')}`);

		await fillIn(user, 'ana@example.com', PASSWORD);

		await waitFor(() => expect(router.state.location.pathname).toBe(ROUTES.home));
	});

	it('is where a signed-out person opening a folder lands, and sends them back there', async () => {
		const folderPath = fillPath(ROUTES.folder, { folderId: ROOT_FOLDER_ID });

		mockApi(SIGNED_OUT);

		const { router } = renderRoute(folderPath);

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('signIn.heading') })).toBeDefined();
		expect(router.state.location.search).toBe(`?${new URLSearchParams({ [RETURN_TO_PARAM]: folderPath }).toString()}`);
	});

	it('takes someone already signed in to their files', async () => {
		mockApi({ ...DRIVE, [`GET ${API_PATHS.me}`]: () => okResponse(ANA) });
		renderRoute(ROUTES.signIn);

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('folders.rootName') })).toBeDefined();
	});

	it('leads to creating an account and to choosing a new password', async () => {
		mockApi(SIGNED_OUT);
		renderRoute(ROUTES.signIn);

		const signUp = await screen.findByRole('link', { name: i18n.t('signIn.noAccount.action') });
		const forgot = screen.getByRole('link', { name: i18n.t('signIn.forgotPassword') });

		expect(signUp.getAttribute('href')).toBe(ROUTES.signUp);
		expect(forgot.getAttribute('href')).toBe(ROUTES.forgotPassword);
	});

	it('says what just happened when a step of the account ends here, with the email filled in', async () => {
		mockApi(SIGNED_OUT);

		// As the page of a link does once its step is done.
		const { router } = renderRoute(ROUTES.forgotPassword);
		const arrival: SignInArrival = { email: 'ana@example.com', notice: 'passwordReset' };

		await screen.findByRole('heading', { level: 1, name: i18n.t('auth.forgotPassword.title') });
		await router.navigate(ROUTES.signIn, { state: arrival });

		expect((await screen.findByText(i18n.t('signIn.notices.passwordReset'))).getAttribute('role')).toBe('status');
		expect(screen.getByLabelText(i18n.t('auth.email'))).toHaveProperty('value', 'ana@example.com');
	});

	it('ignores a state it does not know', async () => {
		mockApi(SIGNED_OUT);

		const { router } = renderRoute(ROUTES.forgotPassword);

		await screen.findByRole('heading', { level: 1, name: i18n.t('auth.forgotPassword.title') });
		await router.navigate(ROUTES.signIn, { state: { email: 'ana@example.com', notice: '<script>' } });

		expect(await screen.findByText(i18n.t('signIn.panelText'))).toBeDefined();
		expect(screen.getByLabelText(i18n.t('auth.email'))).toHaveProperty('value', '');
	});

	it('offers no demonstration where the server has none', async () => {
		mockApi({ ...SIGNED_OUT, [`GET ${API_PATHS.demo}`]: () => okResponse({ isAvailable: false }) });
		renderRoute(ROUTES.signIn);

		await screen.findByRole('button', { name: i18n.t('signIn.action') });

		expect(screen.queryByRole('button', { name: i18n.t('signIn.demo.action') })).toBeNull();
	});

	it('opens the shared demonstration and lands in its files, saying what the account is', async () => {
		const user = userEvent.setup();
		let isSignedIn = false;
		const demo = { ...ANA, email: 'demo@archeion.invalid', isDemo: true };
		const api = mockApi({
			...DRIVE,
			[`GET ${API_PATHS.me}`]: () => (isSignedIn ? okResponse(demo) : errorResponse(401, 'unauthorized')),
			[`GET ${API_PATHS.demo}`]: () => okResponse({ isAvailable: true }),
			[`POST ${API_PATHS.demo}`]: () => {
				isSignedIn = true;

				return NO_CONTENT;
			},
		});

		renderRoute(ROUTES.signIn);
		await user.click(await screen.findByRole('button', { name: i18n.t('signIn.demo.action') }));

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('folders.rootName') })).toBeDefined();
		expect(api.requests.some((request) => request.method === 'POST' && request.path === API_PATHS.demo)).toBe(true);
		const statuses = await screen.findAllByRole('status');

		expect(statuses.some((status) => status.textContent?.includes(i18n.t('demo.notice')))).toBe(true);
	});

	it('has no automatically detectable accessibility violations, with an error showing', async () => {
		const user = userEvent.setup();

		signInApi(() => errorResponse(401, 'invalid_credentials'));
		renderRoute(ROUTES.signIn);
		await fillIn(user, 'ana@example.com', 'not the password');
		await screen.findByText(i18n.t('signIn.wrongCredentials'));

		await expectNoAxeViolations();
	});
});
