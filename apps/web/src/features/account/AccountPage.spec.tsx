import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import { API_PATHS, fillPath, REAUTHENTICATION_PATH, sessionLabelRequestSchema } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { navigateTo } from '@/lib/navigation';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { ANA, errorResponse, mockApi, okResponse, type MockRoutes } from '@/test/mockApi';
import { findRequest } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

vi.mock('@/lib/navigation', () => ({ navigateTo: vi.fn(() => true) }));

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
const TRAIL = {
	items: [
		{ id: '01900000-0000-7000-8000-0000000000f2', action: 'share_link_created', occurredAt: '2026-11-03T10:00:00.000Z' },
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
		[`DELETE ${API_PATHS.me}`]: () => okResponse({ logoutUrl: null }),
	};
}

describe('AccountPage', () => {
	it('names another session, so the list says which is which', async () => {
		const api = mockApi(accountRoutes());

		renderRoute(ROUTES.account);

		const user = userEvent.setup();
		const sessions = await screen.findByRole('region', { name: i18n.t('account.sessions.title') });

		await user.click(
			await within(sessions).findByRole('button', { name: i18n.t('account.sessions.labelAction', { name: i18n.t('account.sessions.other') }) }),
		);

		const dialog = screen.getByRole('dialog', { name: i18n.t('account.sessions.labelDialog.title') });

		await user.type(within(dialog).getByRole('textbox', { name: i18n.t('account.sessions.labelDialog.field') }), 'celular');
		await user.click(within(dialog).getByRole('button', { name: i18n.t('account.sessions.labelDialog.save') }));

		expect(await within(sessions).findByText('celular')).toBeDefined();
		expect(findRequest(api, 'PATCH', fillPath(API_PATHS.meSession, { sessionId: PHONE.id }))?.body).toEqual({ label: 'celular' });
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

		await user.click(await within(sessions).findByRole('button', { name: i18n.t('account.sessions.endOthers', { count: 2 }) }));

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

	it('asks a session opened long ago to sign in again before deleting the account, and keeps it', async () => {
		const routes = { ...accountRoutes(), [`DELETE ${API_PATHS.me}`]: () => errorResponse(401, 'reauthentication_required') };

		mockApi(routes);
		renderRoute(ROUTES.account);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('session.deleteAccount.menu') }));

		const dialog = await screen.findByRole('dialog', { name: i18n.t('session.deleteAccount.title') });

		await user.type(within(dialog).getByLabelText(i18n.t('session.deleteAccount.label')), ANA.email);
		await user.click(within(dialog).getByRole('button', { name: i18n.t('session.deleteAccount.confirm') }));

		expect(await screen.findByText(i18n.t('apiErrors.reauthentication_required'))).toBeDefined();

		await user.click(screen.getByRole('button', { name: i18n.t('session.reauthenticate') }));

		expect(navigateTo).toHaveBeenCalledWith(new URL(REAUTHENTICATION_PATH, window.location.origin).href);
		expect(screen.queryByRole('heading', { level: 1, name: i18n.t('signIn.heading') })).toBeNull();
	});
});
