import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import { API_PATHS, fillApiPath } from '@archeion/shared';

import { shareRoute } from '@/app/routes';
import { navigateTo } from '@/lib/navigation';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { errorResponse, mockApi, okResponse } from '@/test/mockApi';
import { renderRoute } from '@/test/renderRoute';

// Following the download link is browser navigation, which jsdom cannot do.
vi.mock('@/lib/navigation', () => ({ navigateTo: vi.fn(() => true) }));

const TOKEN = 'k7Qe2s9vXbN4pL0aZr8tYwk7Qe2s9vXbN4pL0aZr8tY';
const SIGNED_URL = 'http://storage.test/archeion-files/objects/abc?X-Amz-Signature=fresh';
const SHARE = {
	name: 'relatório.pdf',
	sizeBytes: 2048,
	contentType: 'application/pdf',
	download: { url: SIGNED_URL, expiresAt: '2026-10-28T12:05:00.000Z' },
};
const SIGNED_OUT = { [`GET ${API_PATHS.me}`]: () => errorResponse(401, 'unauthorized') };

describe('SharePage', () => {
	it('shows the shared file to someone signed out, and downloads it with a fresh link', async () => {
		mockApi({ ...SIGNED_OUT, [`GET ${fillApiPath(API_PATHS.publicShare, { token: TOKEN })}`]: () => okResponse(SHARE) });
		renderRoute(shareRoute(TOKEN));

		const user = userEvent.setup();

		expect(await screen.findByRole('heading', { level: 1, name: 'relatório.pdf' })).toBeDefined();
		expect(screen.getByText(i18n.t('shares.public.eyebrow'))).toBeDefined();
		expect(screen.getByText('2 kB')).toBeDefined();
		await user.click(screen.getByRole('button', { name: i18n.t('shares.public.download') }));

		await vi.waitFor(() => expect(navigateTo).toHaveBeenCalledWith(SIGNED_URL));
	});

	it('keeps the token out of the Referer while the page is open', async () => {
		mockApi({ ...SIGNED_OUT, [`GET ${fillApiPath(API_PATHS.publicShare, { token: TOKEN })}`]: () => okResponse(SHARE) });
		renderRoute(shareRoute(TOKEN));

		await screen.findByRole('heading', { level: 1, name: 'relatório.pdf' });

		expect(document.querySelector('meta[name="referrer"]')?.getAttribute('content')).toBe('no-referrer');
	});

	it('says the link is unavailable, whatever the reason', async () => {
		mockApi({ ...SIGNED_OUT, [`GET ${fillApiPath(API_PATHS.publicShare, { token: TOKEN })}`]: () => errorResponse(404, 'not_found') });
		renderRoute(shareRoute(TOKEN));

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('shares.public.unavailableHeading') })).toBeDefined();
	});

	it('does not even ask the API about a malformed token', async () => {
		const api = mockApi(SIGNED_OUT);

		renderRoute(shareRoute('nope'));

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('shares.public.unavailableHeading') })).toBeDefined();
		expect(api.requests.some((request) => request.path.startsWith('/api/public/'))).toBe(false);
	});

	it('has no automatically detectable accessibility violations', async () => {
		mockApi({ ...SIGNED_OUT, [`GET ${fillApiPath(API_PATHS.publicShare, { token: TOKEN })}`]: () => okResponse(SHARE) });
		renderRoute(shareRoute(TOKEN));

		await screen.findByRole('heading', { level: 1, name: 'relatório.pdf' });
		await expectNoAxeViolations();
	});
});
