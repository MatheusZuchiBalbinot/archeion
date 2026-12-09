import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { albumAccessRequestSchema, albumAccessSchema, API_PATHS, fillPath } from '@archeion/shared';

import { albumRoute } from '@/constants/archeion';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { errorResponse, mockApi, okResponse, type MockRequest, type MockResponse } from '@/test/mockApi';
import { renderRoute } from '@/test/renderRoute';

const TOKEN = 'b'.repeat(43);
const PASSWORD = 'segredo123';
const ALBUM = albumAccessSchema.parse({
	name: 'Praia 2026',
	description: 'Uma semana em Ubatuba.',
	coverId: '01900000-0000-7000-8000-000000000092',
	expiresAt: '2026-10-31T12:05:00.000Z',
	files: [
		{
			id: '01900000-0000-7000-8000-000000000091',
			name: 'praia.png',
			sizeBytes: 2048,
			contentType: 'image/png',
			url: 'https://storage.test/praia.png',
		},
		{
			id: '01900000-0000-7000-8000-000000000092',
			name: 'serra.png',
			sizeBytes: 2048,
			contentType: 'image/png',
			url: 'https://storage.test/serra.png',
		},
		{
			id: '01900000-0000-7000-8000-000000000093',
			name: 'roteiro.pdf',
			sizeBytes: 4096,
			contentType: 'application/pdf',
			url: 'https://storage.test/roteiro.pdf',
		},
		// Not followed: only http(s) links are.
		{
			id: '01900000-0000-7000-8000-000000000094',
			name: 'truque.png',
			sizeBytes: 1,
			contentType: 'image/png',
			url: 'javascript:alert(1)',
		},
	],
});

function openWithPassword(request: MockRequest): MockResponse {
	const { password } = albumAccessRequestSchema.parse(request.body);

	return password === PASSWORD ? okResponse(ALBUM) : errorResponse(401, 'share_password_invalid');
}

describe('AlbumPage', () => {
	it('opens an album after its password, as a gallery of its photos and a list of its other files', async () => {
		mockApi({
			[`GET ${fillPath(API_PATHS.publicAlbum, { token: TOKEN })}`]: () => okResponse({ requiresPassword: true }),
			[`POST ${fillPath(API_PATHS.publicAlbumAccess, { token: TOKEN })}`]: openWithPassword,
		});
		renderRoute(albumRoute(TOKEN));

		const user = userEvent.setup();
		const field = await screen.findByLabelText(i18n.t('shares.public.passwordLabel'));

		// Behind a password not even the album's name shows.
		expect(screen.getByRole('heading', { level: 1, name: i18n.t('albums.public.protectedHeading') })).toBeDefined();
		expect(screen.queryByText('Praia 2026')).toBeNull();

		await user.type(field, 'errada123');
		await user.click(screen.getByRole('button', { name: i18n.t('albums.public.open') }));

		expect(await screen.findByText(i18n.t('shares.public.passwordWrong'))).toBeDefined();

		await user.clear(screen.getByLabelText(i18n.t('shares.public.passwordLabel')));
		await user.type(screen.getByLabelText(i18n.t('shares.public.passwordLabel')), PASSWORD);
		await user.click(screen.getByRole('button', { name: i18n.t('albums.public.open') }));

		expect(await screen.findByRole('heading', { level: 1, name: 'Praia 2026' })).toBeDefined();
		expect(screen.getByText('Uma semana em Ubatuba.')).toBeDefined();
		// The cover is decorative: the grid below has the same photo, with its name.
		expect(document.querySelector('img[alt=""][src="https://storage.test/serra.png"]')).not.toBeNull();

		const photos = screen.getByRole('list', { name: i18n.t('albums.public.photos') });

		expect(within(photos).getAllByRole('button')).toHaveLength(2);
		expect(
			screen
				.getByRole('link', { name: i18n.t('albums.public.download', { name: 'roteiro.pdf' }) })
				.getAttribute('href'),
		).toBe('https://storage.test/roteiro.pdf');
		expect(screen.queryByText('truque.png')).toBeNull();
		await expectNoAxeViolations();

		await user.click(within(photos).getByRole('button', { name: i18n.t('albums.public.view', { name: 'praia.png' }) }));

		const viewer = screen.getByRole('dialog', { name: 'praia.png' });

		expect(within(viewer).getByRole('img', { name: 'praia.png' })).toBeDefined();
		await user.click(within(viewer).getByRole('button', { name: i18n.t('viewer.next') }));
		expect(screen.getByRole('dialog', { name: 'serra.png' })).toBeDefined();
	});

	it('says a link that does not work is unavailable', async () => {
		mockApi({ [`GET ${fillPath(API_PATHS.publicAlbum, { token: TOKEN })}`]: () => errorResponse(404, 'not_found') });
		renderRoute(albumRoute(TOKEN));

		expect(await screen.findByText(i18n.t('albums.public.unavailable'))).toBeDefined();
	});
});
