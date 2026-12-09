import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS, fillPath, RETURN_TO_PARAM, sessionLabelRequestSchema } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { ANA, errorResponse, mockApi, okResponse, type MockResponse, type MockRoutes } from '@/test/mockApi';
import { findRequest } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

type SessionFixture = {
	readonly id: string;
	readonly createdAt: string;
	readonly lastSeenAt: string;
	readonly isCurrent: boolean;
	readonly label: string | null;
};

const THIS_SESSION: SessionFixture = {
	id: '01900000-0000-7000-8000-0000000000e1',
	createdAt: '2026-11-04T09:00:00.000Z',
	lastSeenAt: '2026-11-04T12:00:00.000Z',
	isCurrent: true,
	label: null,
};
const PHONE: SessionFixture = {
	id: '01900000-0000-7000-8000-0000000000e2',
	createdAt: '2026-11-01T09:00:00.000Z',
	lastSeenAt: '2026-11-02T12:00:00.000Z',
	isCurrent: false,
	label: null,
};
const NO_CONTENT: MockResponse = { status: 204, body: null };
const NEW_PASSWORD = 'a much better passphrase';
const TRAIL = {
	items: [
		{
			id: '01900000-0000-7000-8000-0000000000f2',
			action: 'share_link_created',
			occurredAt: '2026-11-03T10:00:00.000Z',
		},
		{ id: '01900000-0000-7000-8000-0000000000f1', action: 'sign_in', occurredAt: '2026-11-03T09:00:00.000Z' },
	],
	nextCursor: null,
};

function accountRoutes(): MockRoutes {
	let sessions = [THIS_SESSION, PHONE];

	return {
		[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
		[`GET ${API_PATHS.meSessions}`]: () => okResponse({ items: sessions }),
		[`GET ${API_PATHS.meSecurityEvents}`]: () => okResponse(TRAIL),
		[`DELETE ${fillPath(API_PATHS.meSession, { sessionId: PHONE.id })}`]: () => {
			sessions = [THIS_SESSION];

			return { status: 204, body: null };
		},
		[`PATCH ${fillPath(API_PATHS.meSession, { sessionId: PHONE.id })}`]: (request) => {
			const { label } = sessionLabelRequestSchema.parse(request.body);

			sessions = [THIS_SESSION, { ...PHONE, label }];

			return { status: 204, body: null };
		},
		[`DELETE ${API_PATHS.me}`]: () => NO_CONTENT,
		[`PUT ${API_PATHS.mePassword}`]: () => NO_CONTENT,
		[`POST ${API_PATHS.meEmail}`]: () => ({ status: 202, body: null }),
		[`POST ${API_PATHS.reauthenticate}`]: () => NO_CONTENT,
	};
}

describe('AccountPage', () => {
	it('names another session, so the list says which is which', async () => {
		const api = mockApi(accountRoutes());

		renderRoute(ROUTES.account);

		const user = userEvent.setup();
		const sessions = await screen.findByRole('region', { name: i18n.t('account.sessions.title') });

		await user.click(
			await within(sessions).findByRole('button', {
				name: i18n.t('account.sessions.labelAction', { name: i18n.t('account.sessions.other') }),
			}),
		);

		const dialog = screen.getByRole('dialog', { name: i18n.t('account.sessions.labelDialog.title') });

		await user.type(
			within(dialog).getByRole('textbox', { name: i18n.t('account.sessions.labelDialog.field') }),
			'celular',
		);
		await user.click(within(dialog).getByRole('button', { name: i18n.t('account.sessions.labelDialog.save') }));

		expect(await within(sessions).findByText('celular')).toBeDefined();
		expect(findRequest(api, 'PATCH', fillPath(API_PATHS.meSession, { sessionId: PHONE.id }))?.body).toEqual({
			label: 'celular',
		});
	});

	it('lists the open sessions, ends another one and shows the security trail', async () => {
		const api = mockApi(accountRoutes());

		renderRoute(ROUTES.account);

		const sessions = await screen.findByRole('region', { name: i18n.t('account.sessions.title') });

		expect(await within(sessions).findByText(i18n.t('account.sessions.current'))).toBeDefined();
		// This one ends from "Sign out"; only the others have a button here.
		expect(within(sessions).getAllByRole('button', { name: i18n.t('account.sessions.end') })).toHaveLength(1);

		const trail = screen.getByRole('region', { name: i18n.t('account.trail.title') });

		expect(await within(trail).findByText(i18n.t('account.trail.actions.share_link_created'))).toBeDefined();
		await expectNoAxeViolations();

		await userEvent.setup().click(within(sessions).getByRole('button', { name: i18n.t('account.sessions.end') }));

		expect(await screen.findByText(i18n.t('account.sessions.ended'))).toBeDefined();
		expect(findRequest(api, 'DELETE', fillPath(API_PATHS.meSession, { sessionId: PHONE.id }))).toBeDefined();
		expect(within(sessions).queryByRole('button', { name: i18n.t('account.sessions.end') })).toBeNull();
	});

	it('ends every other session at once, after asking', async () => {
		const laptop = { ...PHONE, id: '01900000-0000-7000-8000-0000000000e3' };
		const api = mockApi({
			...accountRoutes(),
			[`GET ${API_PATHS.meSessions}`]: () => okResponse({ items: [THIS_SESSION, PHONE, laptop] }),
			[`DELETE ${API_PATHS.meOtherSessions}`]: () => okResponse({ ended: 2 }),
		});

		renderRoute(ROUTES.account);

		const user = userEvent.setup();
		const sessions = await screen.findByRole('region', { name: i18n.t('account.sessions.title') });

		await user.click(
			await within(sessions).findByRole('button', { name: i18n.t('account.sessions.endOthers', { count: 2 }) }),
		);

		const confirm = screen.getByRole('dialog', { name: i18n.t('account.sessions.endOthersTitle', { count: 2 }) });

		await user.click(within(confirm).getByRole('button', { name: i18n.t('account.sessions.endOthers', { count: 2 }) }));

		expect(await screen.findByText(i18n.t('account.sessions.othersEnded', { count: 2 }))).toBeDefined();
		expect(findRequest(api, 'DELETE', API_PATHS.meOtherSessions)).toBeDefined();
	});

	it('deletes the account only with its email typed again, then leaves for the sign-in page', async () => {
		const api = mockApi(accountRoutes());

		renderRoute(ROUTES.account);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('session.deleteAccount.menu') }));

		const dialog = await screen.findByRole('dialog', { name: i18n.t('session.deleteAccount.title') });
		const input = within(dialog).getByLabelText(i18n.t('session.deleteAccount.label'));
		const confirm = within(dialog).getByRole('button', { name: i18n.t('session.deleteAccount.confirm') });

		// Another address leaves nothing to confirm: the button waits.
		await user.type(input, 'bruno@example.com');

		expect(confirm.hasAttribute('disabled')).toBe(true);
		expect(findRequest(api, 'DELETE', API_PATHS.me)).toBeUndefined();

		await user.clear(input);
		await user.type(input, ANA.email);
		await user.click(confirm);

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('signIn.heading') })).toBeDefined();
		expect(findRequest(api, 'DELETE', API_PATHS.me)?.body).toEqual({ confirmation: ANA.email });
	});

	it('asks a session opened long ago for the password again before deleting the account, and comes back', async () => {
		const routes = {
			...accountRoutes(),
			[`DELETE ${API_PATHS.me}`]: () => errorResponse(401, 'reauthentication_required'),
		};
		const api = mockApi(routes);
		const { router } = renderRoute(ROUTES.account);
		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('session.deleteAccount.menu') }));

		const dialog = await screen.findByRole('dialog', { name: i18n.t('session.deleteAccount.title') });

		await user.type(within(dialog).getByLabelText(i18n.t('session.deleteAccount.label')), ANA.email);
		await user.click(within(dialog).getByRole('button', { name: i18n.t('session.deleteAccount.confirm') }));

		expect(await screen.findByText(i18n.t('apiErrors.reauthentication_required'))).toBeDefined();

		await user.click(screen.getByRole('button', { name: i18n.t('session.reauthenticate') }));

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('auth.confirmPassword.title') })).toBeDefined();
		expect(router.state.location.search).toBe(
			`?${new URLSearchParams({ [RETURN_TO_PARAM]: ROUTES.account }).toString()}`,
		);

		await user.type(screen.getByLabelText(i18n.t('auth.password')), 'the password of the suite');
		await user.click(screen.getByRole('button', { name: i18n.t('auth.confirmPassword.action') }));

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('account.title') })).toBeDefined();
		expect(findRequest(api, 'POST', API_PATHS.reauthenticate)?.body).toEqual({ password: 'the password of the suite' });
	});

	describe('the password', () => {
		async function openDialog(): Promise<HTMLElement> {
			await userEvent.setup().click(await screen.findByRole('button', { name: i18n.t('account.password.action') }));

			return screen.getByRole('dialog', { name: i18n.t('account.password.dialogTitle') });
		}

		it('changes with the current one typed, and says the other sessions ended', async () => {
			const api = mockApi(accountRoutes());

			renderRoute(ROUTES.account);

			const user = userEvent.setup();
			const dialog = await openDialog();

			await user.type(within(dialog).getByLabelText(i18n.t('auth.currentPassword')), 'the old one');
			await user.type(within(dialog).getByLabelText(i18n.t('auth.newPassword')), NEW_PASSWORD);
			await user.click(within(dialog).getByRole('button', { name: i18n.t('account.password.save') }));

			expect(await screen.findByText(i18n.t('account.password.changed'))).toBeDefined();
			expect(screen.queryByRole('dialog')).toBeNull();
			expect(findRequest(api, 'PUT', API_PATHS.mePassword)?.body).toEqual({
				currentPassword: 'the old one',
				newPassword: NEW_PASSWORD,
				language: 'pt-BR',
			});
		});

		it('says beside the field when the current one is wrong, and keeps the dialog open', async () => {
			mockApi({ ...accountRoutes(), [`PUT ${API_PATHS.mePassword}`]: () => errorResponse(401, 'invalid_credentials') });
			renderRoute(ROUTES.account);

			const user = userEvent.setup();
			const dialog = await openDialog();
			const current = within(dialog).getByLabelText(i18n.t('auth.currentPassword'));

			await user.type(current, 'not it');
			await user.type(within(dialog).getByLabelText(i18n.t('auth.newPassword')), NEW_PASSWORD);
			await user.click(within(dialog).getByRole('button', { name: i18n.t('account.password.save') }));

			expect(await within(dialog).findByText(i18n.t('account.password.wrong'))).toBeDefined();
			expect(current.getAttribute('aria-invalid')).toBe('true');
			expect(current).toHaveProperty('value', '');
			expect(document.activeElement).toBe(current);
		});

		it('refuses a new one that is too easy to guess, beside the new password', async () => {
			mockApi({ ...accountRoutes(), [`PUT ${API_PATHS.mePassword}`]: () => errorResponse(400, 'password_too_weak') });
			renderRoute(ROUTES.account);

			const user = userEvent.setup();
			const dialog = await openDialog();
			const next = within(dialog).getByLabelText(i18n.t('auth.newPassword'));

			await user.type(within(dialog).getByLabelText(i18n.t('auth.currentPassword')), 'the old one');
			await user.type(next, 'password1234');
			await user.click(within(dialog).getByRole('button', { name: i18n.t('account.password.save') }));

			expect(await within(dialog).findByText(i18n.t('apiErrors.password_too_weak'))).toBeDefined();
			expect(next.getAttribute('aria-invalid')).toBe('true');
		});

		it('sends nothing until both are there and the new one is long enough', async () => {
			const api = mockApi(accountRoutes());

			renderRoute(ROUTES.account);

			const user = userEvent.setup();
			const dialog = await openDialog();

			await user.type(within(dialog).getByLabelText(i18n.t('auth.newPassword')), 'short');
			await user.click(within(dialog).getByRole('button', { name: i18n.t('account.password.save') }));

			expect(within(dialog).getByText(i18n.t('auth.passwordMissing'))).toBeDefined();
			expect(within(dialog).getByText(i18n.t('auth.passwordProblems.tooShort', { min: 12 }))).toBeDefined();
			expect(findRequest(api, 'PUT', API_PATHS.mePassword)).toBeUndefined();
			await expectNoAxeViolations();
		});
	});

	describe('the email', () => {
		async function openDialog(): Promise<HTMLElement> {
			await userEvent.setup().click(await screen.findByRole('button', { name: i18n.t('account.email.action') }));

			return screen.getByRole('dialog', { name: i18n.t('account.email.dialogTitle') });
		}

		it('sends a link to the new address and says the change waits for it', async () => {
			const api = mockApi(accountRoutes());

			renderRoute(ROUTES.account);

			const user = userEvent.setup();
			const dialog = await openDialog();

			await user.type(within(dialog).getByLabelText(i18n.t('account.email.newEmail')), 'ana.nova@example.com');
			await user.type(within(dialog).getByLabelText(i18n.t('account.email.password')), 'the password');
			await user.click(within(dialog).getByRole('button', { name: i18n.t('account.email.send') }));

			expect(await screen.findByText(i18n.t('account.email.sent', { email: 'ana.nova@example.com' }))).toBeDefined();
			expect(findRequest(api, 'POST', API_PATHS.meEmail)?.body).toEqual({
				email: 'ana.nova@example.com',
				password: 'the password',
				language: i18n.resolvedLanguage,
			});
		});

		it('says so when the address is already the account’s, and sends nothing', async () => {
			const api = mockApi(accountRoutes());

			renderRoute(ROUTES.account);

			const user = userEvent.setup();
			const dialog = await openDialog();

			await user.type(within(dialog).getByLabelText(i18n.t('account.email.newEmail')), ANA.email.toUpperCase());
			await user.type(within(dialog).getByLabelText(i18n.t('account.email.password')), 'the password');
			await user.click(within(dialog).getByRole('button', { name: i18n.t('account.email.send') }));

			expect(within(dialog).getByText(i18n.t('account.email.same'))).toBeDefined();
			expect(findRequest(api, 'POST', API_PATHS.meEmail)).toBeUndefined();
		});

		it('says beside the field when the password is wrong', async () => {
			mockApi({ ...accountRoutes(), [`POST ${API_PATHS.meEmail}`]: () => errorResponse(401, 'invalid_credentials') });
			renderRoute(ROUTES.account);

			const user = userEvent.setup();
			const dialog = await openDialog();
			const password = within(dialog).getByLabelText(i18n.t('account.email.password'));

			await user.type(within(dialog).getByLabelText(i18n.t('account.email.newEmail')), 'ana.nova@example.com');
			await user.type(password, 'not it');
			await user.click(within(dialog).getByRole('button', { name: i18n.t('account.email.send') }));

			expect(await within(dialog).findByText(i18n.t('account.email.wrong'))).toBeDefined();
			expect(password.getAttribute('aria-invalid')).toBe('true');
			await expectNoAxeViolations();
		});
	});

	it('offers no password nor email to change in the demonstration', async () => {
		mockApi({ ...accountRoutes(), [`GET ${API_PATHS.me}`]: () => okResponse({ ...ANA, isDemo: true }) });
		renderRoute(ROUTES.account);

		await screen.findByRole('region', { name: i18n.t('account.sessions.title') });

		expect(screen.queryByRole('button', { name: i18n.t('account.password.action') })).toBeNull();
		expect(screen.queryByRole('button', { name: i18n.t('account.email.action') })).toBeNull();
	});
});
