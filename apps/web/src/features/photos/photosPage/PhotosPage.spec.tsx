import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { API_PATHS, fillPath, locatedNodeSchema, type PhotoDto } from '@archeion/shared';

import { ROUTES, STORAGE_KEYS } from '@/constants/archeion';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { ANA, file, mockApi, okResponse, ROOT_FOLDER_ID } from '@/test/mockApi';
import { renderRoute } from '@/test/renderRoute';

const AT_ROOT = { id: ROOT_FOLDER_ID, name: '', isRoot: true };

const SIGNED_URL_BASE = 'https://files.example.test/objects/';
// Signed just now: fresh for the whole test.
const SIGNED_LIFETIME_MS = 5 * 60 * 1000;

function photoOf(id: string, name: string, takenAt: string | null): PhotoDto {
	const item = locatedNodeSchema.parse({
		node: file(id, ROOT_FOLDER_ID, name, 2048),
		location: AT_ROOT,
		sharedUntil: null,
	});
	const image = { url: `${SIGNED_URL_BASE}${id}`, expiresAt: new Date(Date.now() + SIGNED_LIFETIME_MS).toISOString() };

	return { item, takenAt, image };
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

		const viewer = await screen.findByRole('dialog', { name: 'praia.jpg' });
		const play = within(viewer).getByRole('button', { name: i18n.t('viewer.play') });

		expect(within(viewer).getByText(i18n.t('viewer.filePosition', { current: 1, total: 2 }))).toBeDefined();
		await user.click(play);
		expect(
			within(viewer)
				.getByRole('button', { name: i18n.t('viewer.pause') })
				.getAttribute('aria-pressed'),
		).toBe('true');
	});

	it('offers no slideshow from the last photo, with nothing to go to', async () => {
		mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${API_PATHS.photos}`]: () => okResponse({ items: [BEACH, MOUNTAIN], nextCursor: null }),
		});
		renderRoute(ROUTES.photos);

		const user = userEvent.setup();
		const june = await screen.findByRole('region', { name: /junho de 2019/i });

		await user.click(within(june).getByRole('button', { name: i18n.t('viewer.openLabel', { name: 'serra.jpg' }) }));

		const viewer = await screen.findByRole('dialog', { name: 'serra.jpg' });

		expect(
			within(viewer)
				.getByRole('button', { name: i18n.t('viewer.play') })
				.hasAttribute('disabled'),
		).toBe(true);
	});

	// A grid scrolled through would otherwise ask once per photo and run into the limit of image links.
	it('draws each thumbnail from the link the listing signed, asking the API for none', async () => {
		const api = mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${API_PATHS.photos}`]: () => okResponse({ items: [BEACH, MOUNTAIN], nextCursor: null }),
		});

		renderRoute(ROUTES.photos);

		const tile = await screen.findByRole('button', { name: i18n.t('viewer.openLabel', { name: 'praia.jpg' }) });
		const image = within(tile).getByRole('presentation');
		const imagePath = fillPath(API_PATHS.fileImage, { fileId: BEACH.item.node.id });

		expect(image.getAttribute('src')).toBe(BEACH.image?.url);
		// The first ones are likely the page's largest paint: never left for later.
		expect(image.getAttribute('loading')).toBe('eager');
		expect(image.getAttribute('fetchpriority')).toBe('high');
		expect(api.requests.some((request) => request.path === imagePath)).toBe(false);
	});

	it('says so when there are no photos yet', async () => {
		mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${API_PATHS.photos}`]: () => okResponse({ items: [], nextCursor: null }),
		});
		renderRoute(ROUTES.photos);

		expect(await screen.findByText(i18n.t('photos.empty'))).toBeDefined();
	});

	it('groups by year, changes shape and size, and remembers each choice', async () => {
		mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${API_PATHS.photos}`]: () => okResponse({ items: [BEACH, MOUNTAIN], nextCursor: null }),
		});
		renderRoute(ROUTES.photos);

		const user = userEvent.setup();

		await screen.findByRole('button', { name: i18n.t('viewer.openLabel', { name: 'praia.jpg' }) });
		await user.click(screen.getByRole('combobox', { name: i18n.t('photos.grouping.label') }));
		await user.click(screen.getByRole('option', { name: i18n.t('photos.grouping.year') }));

		const year = screen.getByRole('region', { name: `2019${i18n.t('photos.count', { count: 2 })}` });

		expect(within(year).getAllByRole('listitem')).toHaveLength(2);
		await user.click(screen.getByRole('button', { name: i18n.t('photos.layout.original') }));
		await user.click(screen.getByRole('button', { name: i18n.t('photos.size.larger') }));

		expect(screen.getByRole('button', { name: i18n.t('photos.size.larger') }).hasAttribute('disabled')).toBe(true);
		expect(localStorage.getItem(STORAGE_KEYS.photoGrouping)).toBe('year');
		expect(localStorage.getItem(STORAGE_KEYS.photoLayout)).toBe('original');
		expect(localStorage.getItem(STORAGE_KEYS.photoSize)).toBe('large');
	});

	it('shows a photo’s details, with the date it was taken, from its own button', async () => {
		const details = {
			kind: 'file',
			contentType: 'image/jpeg',
			versionCount: 0,
			activeLinkCount: 0,
			content: {
				status: 'ready',
				excerpt: '',
				wordCount: 0,
				pageCount: null,
				slideCount: null,
				takenAt: '2019-07-14T10:30:00.000Z',
			},
		};

		mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${API_PATHS.photos}`]: () => okResponse({ items: [BEACH, MOUNTAIN], nextCursor: null }),
			[`GET ${fillPath(API_PATHS.nodeDetails, { nodeId: BEACH.item.node.id })}`]: () => okResponse(details),
		});
		renderRoute(ROUTES.photos);

		const user = userEvent.setup();

		await user.click(
			await screen.findByRole('button', { name: i18n.t('folders.actionsLabel', { name: 'praia.jpg' }) }),
		);
		await user.click(screen.getByRole('button', { name: i18n.t('details.title') }));

		const panel = screen.getByRole('region', { name: i18n.t('details.title') });

		expect(within(panel).getByRole('heading', { level: 3, name: 'praia.jpg' })).toBeDefined();
		expect(await within(panel).findByText(i18n.t('details.facts.takenAt'))).toBeDefined();
		await expectNoAxeViolations();
	});

	describe('in a browser west of UTC', () => {
		afterEach(() => {
			vi.unstubAllEnvs();
		});

		// The API sends the camera's clock as UTC: read in São Paulo, a photo of 1 a.m. would show the
		// night before, in the day before's group.
		it('puts a photo taken at 1 a.m. on its own day, as the camera saw it', async () => {
			vi.stubEnv('TZ', 'America/Sao_Paulo');
			localStorage.setItem(STORAGE_KEYS.photoGrouping, 'day');

			const night = photoOf('01900000-0000-7000-8000-0000000000c3', 'festa.jpg', '2025-07-16T01:00:00.000Z');

			mockApi({
				[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
				[`GET ${API_PATHS.photos}`]: () => okResponse({ items: [night], nextCursor: null }),
			});
			renderRoute(ROUTES.photos);

			const day = await screen.findByRole('region', { name: /16 de julho de 2025/i });

			expect(
				within(day).getByRole('button', { name: i18n.t('viewer.openLabel', { name: 'festa.jpg' }) }),
			).toBeDefined();
		});
	});
});
