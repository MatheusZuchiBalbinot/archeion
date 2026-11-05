import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS, fillApiPath } from '@archeion/shared';

import { ROUTES } from '@/constants/routes';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { ANA, mockApi, okResponse, type MockRoutes } from '@/test/mockApi';
import { findRequest } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

const THIS_SESSION = {
	id: '01900000-0000-7000-8000-0000000000e1',
	createdAt: '2026-11-04T09:00:00.000Z',
	lastSeenAt: '2026-11-04T12:00:00.000Z',
	isCurrent: true,
};
const PHONE = {
	id: '01900000-0000-7000-8000-0000000000e2',
	createdAt: '2026-11-01T09:00:00.000Z',
	lastSeenAt: '2026-11-02T12:00:00.000Z',
	isCurrent: false,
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
		[`DELETE ${fillApiPath(API_PATHS.meSession, { sessionId: PHONE.id })}`]: () => {
			sessions = [THIS_SESSION];

			return { status: 204, body: null };
		},
		[`DELETE ${API_PATHS.me}`]: () => okResponse({ logoutUrl: null }),
	};
}

describe('AccountPage', () => {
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
		expect(findRequest(api, 'DELETE', fillApiPath(API_PATHS.meSession, { sessionId: PHONE.id }))).toBeDefined();
		expect(within(sessions).queryByRole('button', { name: i18n.t('account.sessions.end') })).toBeNull();
	});

	it('deletes the account only with its email typed again, then leaves for the sign-in page', async () => {
		const api = mockApi(accountRoutes());

		renderRoute(ROUTES.account);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('session.deleteAccount.menu') }));

		const dialog = await screen.findByRole('dialog', { name: i18n.t('session.deleteAccount.title') });
		const input = within(dialog).getByLabelText(i18n.t('session.deleteAccount.label'));
		const confirm = within(dialog).getByRole('button', { name: i18n.t('session.deleteAccount.confirm') });

		await user.type(input, 'bruno@example.com');
		await user.click(confirm);

		expect(input.getAttribute('aria-invalid')).toBe('true');
		expect(within(dialog).getByText(i18n.t('session.deleteAccount.mismatch'))).toBeDefined();
		expect(findRequest(api, 'DELETE', API_PATHS.me)).toBeUndefined();

		await user.clear(input);
		await user.type(input, ANA.email);
		await user.click(confirm);

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('signIn.heading') })).toBeDefined();
		expect(findRequest(api, 'DELETE', API_PATHS.me)?.body).toEqual({ confirmation: ANA.email });
	});
});
