import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import {
	API_PATHS,
	collectionIdSchema,
	collectionRequestSchema,
	fillPath,
	type CollectionDto,
	type LocatedNode,
} from '@archeion/shared';

import { collectionRoute, folderRoute, ROUTES } from '@/constants/archeion';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { loadPagesFirst } from '@/test/loadPagesFirst';
import { file, okResponse, type MockRequest, type MockResponse } from '@/test/mockApi';
import { findRequest, HOME, mockDrive } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';
import { pickRowAction } from '@/test/rowActions';

const RENT = file('01900000-0000-7000-8000-000000000081', HOME.id, 'aluguel.pdf', 1536);
const COLLECTION_ID = collectionIdSchema.parse('01900000-0000-7000-8000-0000000000c1');
const IN_HOME = { id: HOME.id, name: 'Casa', isRoot: false };
const NOW = '2026-10-31T12:00:00.000Z';

// One person's collections in memory: made, filled and emptied through the mocked API.
function collectionRoutes(): Record<string, (request: MockRequest) => MockResponse> {
	let collection: CollectionDto | null = null;
	let items: ReadonlyArray<LocatedNode> = [];
	const itemPath = fillPath(API_PATHS.collectionItem, { collectionId: COLLECTION_ID, nodeId: RENT.id });

	function current(): CollectionDto {
		if (collection === null) {
			throw new Error('No collection yet');
		}

		return { ...collection, itemCount: items.length };
	}

	return {
		[`GET ${API_PATHS.collections}`]: () => okResponse({ items: collection === null ? [] : [current()] }),
		[`POST ${API_PATHS.collections}`]: (request) => {
			const { name } = collectionRequestSchema.parse(request.body);

			collection = {
				id: COLLECTION_ID,
				name,
				description: null,
				coverId: null,
				itemCount: 0,
				createdAt: NOW,
				updatedAt: NOW,
			};

			return { status: 201, body: current() };
		},
		[`GET ${fillPath(API_PATHS.collectionItems, { collectionId: COLLECTION_ID })}`]: () =>
			okResponse({ items, nextCursor: null }),
		[`PUT ${itemPath}`]: () => {
			items = [{ node: RENT, location: IN_HOME, sharedUntil: null }];

			return okResponse(current());
		},
		[`DELETE ${itemPath}`]: () => {
			items = [];

			return okResponse(current());
		},
	};
}

describe('CollectionPage', () => {
	loadPagesFirst([ROUTES.folder, ROUTES.collection]);

	it('gathers an item into a new collection from its menu, lists it there with where it is, and takes it out', async () => {
		const api = mockDrive({ files: [RENT], extraRoutes: collectionRoutes() });

		renderRoute(folderRoute(HOME.id));

		const user = userEvent.setup();

		await pickRowAction(user, 'aluguel.pdf', i18n.t('collections.addTo'));

		const picker = screen.getByRole('dialog', { name: i18n.t('collections.picker.title', { name: 'aluguel.pdf' }) });

		await user.type(within(picker).getByLabelText(i18n.t('collections.picker.newLabel')), 'Imposto 2026');
		await user.click(within(picker).getByRole('button', { name: i18n.t('collections.picker.create') }));

		expect(
			await screen.findByText(i18n.t('collections.toasts.added', { count: 1, collection: 'Imposto 2026' })),
		).toBeDefined();
		expect(findRequest(api, 'POST', API_PATHS.collections)?.body).toEqual({ name: 'Imposto 2026' });

		await user.click(await screen.findByRole('link', { name: 'Imposto 2026' }));

		expect(await screen.findByRole('heading', { level: 1, name: 'Imposto 2026' })).toBeDefined();
		expect(await screen.findByRole('link', { name: 'Casa' })).toBeDefined();
		await expectNoAxeViolations();

		await pickRowAction(user, 'aluguel.pdf', i18n.t('collections.removeFrom'));

		expect(await screen.findByText(i18n.t('collections.empty'))).toBeDefined();
		expect(
			findRequest(api, 'DELETE', fillPath(API_PATHS.collectionItem, { collectionId: COLLECTION_ID, nodeId: RENT.id })),
		).toBeDefined();
	});

	it('orders its items and picks a photo as its album cover from their menus, and takes a description', async () => {
		const photo = file('01900000-0000-7000-8000-000000000082', HOME.id, 'praia.png', 2048);
		const collection = {
			id: COLLECTION_ID,
			name: 'Viagem',
			description: null,
			coverId: null,
			itemCount: 2,
			createdAt: NOW,
			updatedAt: NOW,
		};
		const items = [
			{ node: RENT, location: IN_HOME, sharedUntil: null },
			{ node: photo, location: IN_HOME, sharedUntil: null },
		];
		const routes: Record<string, (request: MockRequest) => MockResponse> = {
			[`GET ${API_PATHS.collections}`]: () => okResponse({ items: [collection] }),
			[`GET ${fillPath(API_PATHS.collectionItems, { collectionId: COLLECTION_ID })}`]: () =>
				okResponse({ items, nextCursor: null }),
			[`POST ${fillPath(API_PATHS.collectionItemMove, { collectionId: COLLECTION_ID, nodeId: photo.id })}`]: () =>
				okResponse(collection),
			[`PUT ${fillPath(API_PATHS.collectionCover, { collectionId: COLLECTION_ID })}`]: () =>
				okResponse({ ...collection, coverId: photo.id }),
			[`PATCH ${fillPath(API_PATHS.collection, { collectionId: COLLECTION_ID })}`]: () =>
				okResponse({ ...collection, description: 'Lisboa' }),
		};
		const api = mockDrive({ files: [RENT, photo], extraRoutes: routes });

		renderRoute(collectionRoute(COLLECTION_ID));

		const user = userEvent.setup();

		// The first item goes no higher, the last no lower.
		await user.click(await screen.findByRole('button', { name: i18n.t('folders.actionsLabel', { name: RENT.name }) }));
		expect(screen.queryByRole('button', { name: i18n.t('collections.moveUp') })).toBeNull();
		expect(screen.getByRole('button', { name: i18n.t('collections.moveDown') })).toBeDefined();
		await user.keyboard('{Escape}');

		await pickRowAction(user, 'praia.png', i18n.t('collections.moveUp'));
		await vi.waitFor(() =>
			expect(
				findRequest(
					api,
					'POST',
					fillPath(API_PATHS.collectionItemMove, { collectionId: COLLECTION_ID, nodeId: photo.id }),
				)?.body,
			).toEqual({
				direction: 'up',
			}),
		);

		await pickRowAction(user, 'praia.png', i18n.t('collections.setCover'));
		expect(await screen.findByText(i18n.t('collections.toasts.coverSet', { name: 'praia.png' }))).toBeDefined();
		expect(findRequest(api, 'PUT', fillPath(API_PATHS.collectionCover, { collectionId: COLLECTION_ID }))?.body).toEqual(
			{ nodeId: photo.id },
		);

		// A PDF cannot be a cover: its menu does not offer it.
		await user.click(screen.getByRole('button', { name: i18n.t('folders.actionsLabel', { name: 'aluguel.pdf' }) }));
		expect(screen.queryByRole('button', { name: i18n.t('collections.setCover') })).toBeNull();
		await user.keyboard('{Escape}');

		await user.click(screen.getByRole('button', { name: i18n.t('collections.edit') }));

		const dialog = screen.getByRole('dialog', { name: i18n.t('collections.nameDialog.editTitle', { name: 'Viagem' }) });

		await user.type(within(dialog).getByLabelText(i18n.t('collections.nameDialog.descriptionLabel')), 'Lisboa');
		await user.click(within(dialog).getByRole('button', { name: i18n.t('collections.nameDialog.save') }));

		await vi.waitFor(() =>
			expect(findRequest(api, 'PATCH', fillPath(API_PATHS.collection, { collectionId: COLLECTION_ID }))?.body).toEqual({
				name: 'Viagem',
				description: 'Lisboa',
			}),
		);
	});
});
