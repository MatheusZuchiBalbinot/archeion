import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS, collectionIdSchema, collectionRequestSchema, fillApiPath, type CollectionDto, type LocatedNode } from '@archeion/shared';

import { folderRoute } from '@/app/routes';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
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
	const itemPath = fillApiPath(API_PATHS.collectionItem, { collectionId: COLLECTION_ID, nodeId: RENT.id });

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

			collection = { id: COLLECTION_ID, name, itemCount: 0, createdAt: NOW, updatedAt: NOW };

			return { status: 201, body: current() };
		},
		[`GET ${fillApiPath(API_PATHS.collectionItems, { collectionId: COLLECTION_ID })}`]: () => okResponse({ items, nextCursor: null }),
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
	it('gathers an item into a new collection from its menu, lists it there with where it is, and takes it out', async () => {
		const api = mockDrive({ files: [RENT], extraRoutes: collectionRoutes() });

		renderRoute(folderRoute(HOME.id));

		const user = userEvent.setup();

		await pickRowAction(user, 'aluguel.pdf', i18n.t('collections.addTo'));

		const picker = screen.getByRole('dialog', { name: i18n.t('collections.picker.title', { name: 'aluguel.pdf' }) });

		await user.type(within(picker).getByLabelText(i18n.t('collections.picker.newLabel')), 'Imposto 2026');
		await user.click(within(picker).getByRole('button', { name: i18n.t('collections.picker.create') }));

		expect(await screen.findByText(i18n.t('collections.toasts.added', { count: 1, collection: 'Imposto 2026' }))).toBeDefined();
		expect(findRequest(api, 'POST', API_PATHS.collections)?.body).toEqual({ name: 'Imposto 2026' });

		await user.click(await screen.findByRole('link', { name: 'Imposto 2026' }));

		expect(await screen.findByRole('heading', { level: 1, name: 'Imposto 2026' })).toBeDefined();
		expect(await screen.findByRole('link', { name: 'Casa' })).toBeDefined();
		await expectNoAxeViolations();

		await pickRowAction(user, 'aluguel.pdf', i18n.t('collections.removeFrom'));

		expect(await screen.findByText(i18n.t('collections.empty'))).toBeDefined();
		expect(findRequest(api, 'DELETE', fillApiPath(API_PATHS.collectionItem, { collectionId: COLLECTION_ID, nodeId: RENT.id }))).toBeDefined();
	});
});
