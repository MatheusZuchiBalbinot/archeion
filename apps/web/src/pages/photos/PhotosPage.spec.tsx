import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS, locatedNodeSchema, type PhotoDto } from '@archeion/shared';

import { ROUTES } from '@/app/routes';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { ANA, file, mockApi, okResponse, ROOT_FOLDER_ID } from '@/test/mockApi';
import { renderRoute } from '@/test/renderRoute';

const AT_ROOT = { id: ROOT_FOLDER_ID, name: '', isRoot: true };

function photoOf(id: string, name: string, takenAt: string | null): PhotoDto {
	return { item: locatedNodeSchema.parse({ node: file(id, ROOT_FOLDER_ID, name, 2048), location: AT_ROOT, sharedUntil: null }), takenAt };
}

const BEACH = photoOf('01900000-0000-7000-8000-0000000000c1', 'praia.jpg', '2019-07-14T10:30:00.000Z');
const MOUNTAIN = photoOf('01900000-0000-7000-8000-0000000000c2', 'serra.jpg', '2019-06-02T09:00:00.000Z');

describe('PhotosPage', () => {
	it('shows the photos month by month and opens the viewer on the one picked, with a slideshow', async () => {
		mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${API_PATHS.photos}`]: () => okResponse({ items: [BEACH, MOUNTAIN], nextCursor: null }),
		});
		renderRoute(ROUTES.photos);

		const user = userEvent.setup();
		const july = await screen.findByRole('region', { name: /julho de 2019/i });

		expect(screen.getByRole('region', { name: /junho de 2019/i })).toBeDefined();
		expect(screen.getByRole('link', { name: i18n.t('nav.photos') }).getAttribute('aria-current')).toBe('page');
		await expectNoAxeViolations();

		await user.click(within(july).getByRole('button', { name: i18n.t('viewer.openLabel', { name: 'praia.jpg' }) }));

		const viewer = screen.getByRole('dialog', { name: 'praia.jpg' });
		const play = within(viewer).getByRole('button', { name: i18n.t('viewer.play') });

		expect(within(viewer).getByText(i18n.t('viewer.position', { current: 1, total: 2 }))).toBeDefined();
		await user.click(play);
		expect(
			within(viewer)
				.getByRole('button', { name: i18n.t('viewer.pause') })
				.getAttribute('aria-pressed'),
		).toBe('true');
	});

	it('says so when there are no photos yet', async () => {
		mockApi({ [`GET ${API_PATHS.me}`]: () => okResponse(ANA), [`GET ${API_PATHS.photos}`]: () => okResponse({ items: [], nextCursor: null }) });
		renderRoute(ROUTES.photos);

		expect(await screen.findByText(i18n.t('photos.empty'))).toBeDefined();
	});
});
