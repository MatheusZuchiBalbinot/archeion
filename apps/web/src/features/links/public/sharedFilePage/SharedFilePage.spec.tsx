import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { API_PATHS, fillPath } from '@archeion/shared';

import { sharedFileRoute } from '@/constants/archeion';
import { navigateTo } from '@/lib/navigation';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { errorResponse, mockApi, okResponse, rawResponse } from '@/test/mockApi';
import { renderRoute } from '@/test/renderRoute';

// Following the download link is browser navigation, which jsdom cannot do.
vi.mock('@/lib/navigation', () => ({ navigateTo: vi.fn(() => true) }));

// A token's 43 base64url characters, plainly made up.
const TOKEN = 'A'.repeat(43);
const SIGNED_URL = 'http://storage.test/archeion-files/objects/abc?X-Amz-Signature=fresh';
const DETAILS = { name: 'relatório.pdf', sizeBytes: 2048, contentType: 'application/pdf' };
const SHARE = { ...DETAILS, requiresPassword: false };
const PROTECTED_SHARE = { requiresPassword: true };
const PASSWORD = 'lisboa2026';
const SHARE_PATH = fillPath(API_PATHS.publicShare, { token: TOKEN });
const ACCESS_PATH = fillPath(API_PATHS.publicShareAccess, { token: TOKEN });
const UNLOCK_PATH = fillPath(API_PATHS.publicShareUnlock, { token: TOKEN });
// Far in the future: the grant stays valid for the whole test.
const ACCESS = { download: { url: SIGNED_URL, expiresAt: '2999-01-01T00:00:00.000Z' } };
const SIGNED_OUT = { [`GET ${API_PATHS.me}`]: () => errorResponse(401, 'unauthorized') };

describe('SharedFilePage', () => {
	beforeEach(() => {
		vi.mocked(navigateTo).mockClear();
	});

	it('shows the shared file to someone signed out, and downloads it through a counted access', async () => {
		const api = mockApi({
			...SIGNED_OUT,
			[`GET ${SHARE_PATH}`]: () => okResponse(SHARE),
			[`POST ${ACCESS_PATH}`]: () => okResponse(ACCESS),
		});

		renderRoute(sharedFileRoute(TOKEN));

		const user = userEvent.setup();

		expect(await screen.findByRole('heading', { level: 1, name: 'relatório.pdf' })).toBeDefined();
		expect(screen.getByText(i18n.t('shares.public.eyebrow'))).toBeDefined();
		expect(screen.getByText('2 kB')).toBeDefined();
		await user.click(screen.getByRole('button', { name: i18n.t('shares.public.download') }));

		await vi.waitFor(() => expect(navigateTo).toHaveBeenCalledWith(SIGNED_URL));
		expect(api.requests.filter((request) => request.method === 'POST' && request.path === ACCESS_PATH)).toHaveLength(1);
	});

	it('opens the file on the page, and then downloads it on the same access', async () => {
		const notes = { ...SHARE, name: 'notas.txt', contentType: 'text/plain; charset=utf-8' };
		const api = mockApi({
			...SIGNED_OUT,
			[`GET ${SHARE_PATH}`]: () => okResponse(notes),
			[`POST ${ACCESS_PATH}`]: () => okResponse(ACCESS),
			[`GET ${new URL(SIGNED_URL).pathname}`]: () => rawResponse('levar o passaporte'),
		});

		renderRoute(sharedFileRoute(TOKEN));

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('shares.public.open') }));

		expect(await screen.findByText('levar o passaporte')).toBeDefined();
		await user.click(screen.getByRole('button', { name: i18n.t('shares.public.download') }));

		await vi.waitFor(() => expect(navigateTo).toHaveBeenCalledWith(SIGNED_URL));
		expect(api.requests.filter((request) => request.method === 'POST' && request.path === ACCESS_PATH)).toHaveLength(1);
	});

	it('says nothing of a protected file before the right password, then opens it with that password', async () => {
		const api = mockApi({
			...SIGNED_OUT,
			[`GET ${SHARE_PATH}`]: () => okResponse(PROTECTED_SHARE),
			[`POST ${UNLOCK_PATH}`]: (request) =>
				hasPassword(request.body) ? okResponse(DETAILS) : errorResponse(401, 'share_password_invalid'),
			[`POST ${ACCESS_PATH}`]: () => okResponse(ACCESS),
		});

		renderRoute(sharedFileRoute(TOKEN));

		const user = userEvent.setup();
		const field = await screen.findByLabelText(i18n.t('shares.public.passwordLabel'));

		expect(screen.getByRole('heading', { level: 1, name: i18n.t('shares.public.protectedHeading') })).toBeDefined();
		expect(screen.queryByText('relatório.pdf')).toBeNull();

		await user.type(field, 'errada');
		// What was typed can be checked before it is sent.
		await user.click(screen.getByRole('button', { name: i18n.t('passwordInput.show') }));
		expect(field.getAttribute('type')).toBe('text');
		await user.click(screen.getByRole('button', { name: i18n.t('shares.public.unlock') }));

		expect(await screen.findByText(i18n.t('shares.public.passwordWrong'))).toBeDefined();
		expect(field.getAttribute('aria-invalid')).toBe('true');

		await user.clear(field);
		await user.type(field, PASSWORD);
		await user.click(screen.getByRole('button', { name: i18n.t('shares.public.unlock') }));

		// The form that had the focus is gone: the file's heading takes it.
		await vi.waitFor(() =>
			expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'relatório.pdf' })),
		);
		await user.click(screen.getByRole('button', { name: i18n.t('shares.public.download') }));

		await vi.waitFor(() => expect(navigateTo).toHaveBeenCalledWith(SIGNED_URL));
		expect(screen.getByRole('heading', { level: 1, name: 'relatório.pdf' })).toBeDefined();
		// Unlocking counts nothing: the only access is the download, which carries the password again.
		expect(api.requests.filter((request) => request.path === ACCESS_PATH).map((request) => request.body)).toEqual([
			{ password: PASSWORD },
		]);
	});

	it('says the link is unavailable when it is used up while the page is open', async () => {
		mockApi({
			...SIGNED_OUT,
			[`GET ${SHARE_PATH}`]: () => okResponse(SHARE),
			[`POST ${ACCESS_PATH}`]: () => errorResponse(404, 'not_found'),
		});
		renderRoute(sharedFileRoute(TOKEN));

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('shares.public.download') }));

		expect(
			await screen.findByRole('heading', { level: 1, name: i18n.t('shares.public.unavailableHeading') }),
		).toBeDefined();
	});

	it('keeps the token out of the Referer while the page is open', async () => {
		mockApi({ ...SIGNED_OUT, [`GET ${SHARE_PATH}`]: () => okResponse(SHARE) });
		renderRoute(sharedFileRoute(TOKEN));

		await screen.findByRole('heading', { level: 1, name: 'relatório.pdf' });

		expect(document.querySelector('meta[name="referrer"]')?.getAttribute('content')).toBe('no-referrer');
	});

	it('says the link is unavailable, whatever the reason', async () => {
		mockApi({
			...SIGNED_OUT,
			[`GET ${fillPath(API_PATHS.publicShare, { token: TOKEN })}`]: () => errorResponse(404, 'not_found'),
		});
		renderRoute(sharedFileRoute(TOKEN));

		expect(
			await screen.findByRole('heading', { level: 1, name: i18n.t('shares.public.unavailableHeading') }),
		).toBeDefined();
	});

	it('does not even ask the API about a malformed token', async () => {
		const api = mockApi(SIGNED_OUT);

		renderRoute(sharedFileRoute('nope'));

		expect(
			await screen.findByRole('heading', { level: 1, name: i18n.t('shares.public.unavailableHeading') }),
		).toBeDefined();
		expect(api.requests.some((request) => request.path.startsWith('/api/public/'))).toBe(false);
	});

	it('has no automatically detectable accessibility violations', async () => {
		mockApi({ ...SIGNED_OUT, [`GET ${SHARE_PATH}`]: () => okResponse(SHARE) });
		renderRoute(sharedFileRoute(TOKEN));

		await screen.findByRole('heading', { level: 1, name: 'relatório.pdf' });
		await expectNoAxeViolations();
	});
});

function hasPassword(body: unknown): boolean {
	return typeof body === 'object' && body !== null && 'password' in body && body.password === PASSWORD;
}
