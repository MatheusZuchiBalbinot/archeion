import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import {
	API_PATHS,
	fillPath,
	restoreConflictSchema,
	restoreRequestSchema,
	trashEntrySchema,
	type RestoreConflict,
	type TrashEntry,
} from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import {
	ANA,
	errorResponse,
	file,
	folder,
	holdRequests,
	mockApi,
	okResponse,
	ROOT_FOLDER_ID,
	type MockApi,
	type MockRequest,
	type MockResponse,
	type MockRoutes,
} from '@/test/mockApi';
import { findRequest, mockDrive, WORK } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';
import { pickRowAction } from '@/test/rowActions';

const NOTES_BATCH = '01900000-0000-7000-8000-0000000000b1';
const REPORT_BATCH = '01900000-0000-7000-8000-0000000000b2';
const NOTES = folder('01900000-0000-7000-8000-0000000000c1', ROOT_FOLDER_ID, 'Notas');
const REPORT = file('01900000-0000-7000-8000-0000000000c2', ROOT_FOLDER_ID, 'relatório.pdf', 2048);
const TRASHED_AT = '2026-10-28T12:00:00.000Z';
const ENTRIES: ReadonlyArray<TrashEntry> = [
	trashEntrySchema.parse({
		batchId: NOTES_BATCH,
		node: NOTES,
		trashedAt: TRASHED_AT,
		sizeBytes: 0,
		origin: { id: ROOT_FOLDER_ID, name: '', isRoot: true },
	}),
	trashEntrySchema.parse({ batchId: REPORT_BATCH, node: REPORT, trashedAt: TRASHED_AT, sizeBytes: 2048, origin: null }),
];

const TRASH_COUNTS = { folder: 1, image: 0, video: 0, document: 1, spreadsheet: 0, presentation: 0, archive: 0 };

function entriesOfType(type: string | null): ReadonlyArray<TrashEntry> {
	return type === null ? ENTRIES : ENTRIES.filter((entry) => (type === 'folder') === (entry.node.kind === 'folder'));
}

function conflictOf(batchId: string, name: string): RestoreConflict {
	const destination = { id: ROOT_FOLDER_ID, name: '', isRoot: true };

	return restoreConflictSchema.parse({
		batchId,
		name,
		kind: 'folder',
		destination,
		existing: { id: WORK.id, kind: 'folder' },
	});
}

const BOTH_CONFLICTS = [conflictOf(NOTES_BATCH, 'Notas'), conflictOf(REPORT_BATCH, 'relatório.pdf')];

// The restore answers with the conflicts while some item has no resolution, then restores everything.
const USAGE = {
	usedBytes: 2048,
	quotaBytes: 1_000_000_000,
	itemCount: 2,
	itemLimit: 10_000,
	byContentType: [],
	trashBytes: 2048,
	trashFiles: 1,
	versionBytes: 0,
	aiRequestsToday: 0,
	aiRequestsPerDay: 100,
};

function mockTrash(conflicts: ReadonlyArray<RestoreConflict> = [], extraRoutes: MockRoutes = {}): MockApi {
	function restore(request: MockRequest): MockResponse {
		const body = restoreRequestSchema.parse(request.body);
		const unresolved = conflicts.filter(
			(conflict) => body.items.find((item) => item.batchId === conflict.batchId)?.resolution === undefined,
		);

		if (unresolved.length > 0) {
			return {
				status: 409,
				body: { error: { code: 'restore_conflict', message: 'conflict', details: { conflicts: unresolved } } },
			};
		}

		return okResponse({
			items: body.items.map((item) => (item.batchId === NOTES_BATCH ? NOTES : REPORT)),
			revokedLinkCount: 0,
		});
	}

	return mockApi({
		[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
		[`GET ${API_PATHS.trash}`]: (request) =>
			okResponse({ items: entriesOfType(request.query.get('type')), nextCursor: null }),
		[`GET ${API_PATHS.trashTypes}`]: () => okResponse({ counts: TRASH_COUNTS }),
		[`GET ${API_PATHS.meUsage}`]: () => okResponse(USAGE),
		[`POST ${API_PATHS.trashRestore}`]: restore,
		[`POST ${API_PATHS.trashEmpty}`]: () => okResponse({ removedItems: 3 }),
		[`POST ${API_PATHS.trashDelete}`]: () => okResponse({ removedItems: 1 }),
		...extraRoutes,
	});
}

function restoreBodies(api: MockApi): ReadonlyArray<unknown> {
	return api.requests.filter((request) => request.path === API_PATHS.trashRestore).map((request) => request.body);
}

describe('TrashPage', () => {
	it('lists the trashed items with their kind and size, and links itself as the current page', async () => {
		mockTrash();
		renderRoute(ROUTES.trash);

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('trash.heading') })).toBeDefined();
		expect(await screen.findByRole('checkbox', { name: /Notas/ })).toBeDefined();
		expect(screen.getByText(/Arquivo · 2 kB/)).toBeDefined();
		// The bar for the selected items shows only once something is selected.
		expect(screen.queryByRole('region', { name: i18n.t('bulk.label') })).toBeNull();
		expect(screen.getByRole('columnheader', { name: 'Exclusão em' })).toBeDefined();
		expect(screen.getByRole('link', { name: i18n.t('nav.trash') }).getAttribute('aria-current')).toBe('page');
	});

	it('says up front that the links of what is here stopped working, and that restoring does not bring them back', async () => {
		mockTrash();
		renderRoute(ROUTES.trash);

		expect(await screen.findByText(/os links .* deixaram de funcionar e não voltam com a restauração/i)).toBeDefined();
	});

	it('says where each item was, and filters the trash by part of a name on the server', async () => {
		const api = mockTrash();

		renderRoute(ROUTES.trash);

		const notesRow = await screen.findByRole('row', { name: /Notas/ });

		expect(within(notesRow).getByRole('link', { name: i18n.t('folders.rootName') })).toBeDefined();
		expect(screen.getByText(i18n.t('trash.originGone'))).toBeDefined();

		await userEvent.setup().type(screen.getByRole('searchbox', { name: i18n.t('folders.filter.label') }), 'rel');

		await vi.waitFor(() =>
			expect(
				api.requests
					.filter((request) => request.path === API_PATHS.trash)
					.at(-1)
					?.query.get('q'),
			).toBe('rel'),
		);
	});

	it('narrows the trash to the kind of what was trashed, with the count of each kind, kept in the address', async () => {
		const api = mockTrash();
		const { router } = renderRoute(ROUTES.trash);
		const user = userEvent.setup();

		await screen.findByRole('row', { name: /Notas/ });
		await user.click(screen.getByRole('combobox', { name: i18n.t('search.filters.type') }));
		await user.click(
			screen.getByRole('option', {
				name: i18n.t('search.filters.typeCount', { type: i18n.t('search.filters.types.folder'), n: 1 }),
			}),
		);

		await vi.waitFor(() => expect(router.state.location.search).toBe('?type=folder'));
		expect(
			api.requests
				.filter((request) => request.path === API_PATHS.trash)
				.at(-1)
				?.query.get('type'),
		).toBe('folder');
		await vi.waitFor(() => expect(screen.queryByRole('row', { name: /relatório/ })).toBeNull());
		await user.click(screen.getByRole('button', { name: i18n.t('folders.filter.clear') }));

		expect(await screen.findByRole('row', { name: /relatório/ })).toBeDefined();
	});

	it('opens filtered from the address, which follows the field', async () => {
		const api = mockTrash();
		const { router } = renderRoute(`${ROUTES.trash}?filter=rel`);

		expect(await screen.findByRole('searchbox', { name: i18n.t('folders.filter.label') })).toHaveProperty(
			'value',
			'rel',
		);
		await vi.waitFor(() =>
			expect(
				api.requests
					.filter((request) => request.path === API_PATHS.trash)
					.at(-1)
					?.query.get('q'),
			).toBe('rel'),
		);

		await userEvent.setup().type(screen.getByRole('searchbox', { name: i18n.t('folders.filter.label') }), 'at');

		await vi.waitFor(() => expect(router.state.location.search).toBe('?filter=relat'));
	});

	it('says what the trash holds, and lists it by size when asked, the order kept in the address', async () => {
		const api = mockTrash();
		const { router } = renderRoute(ROUTES.trash);
		const user = userEvent.setup();

		expect(await screen.findByText(i18n.t('trash.held', { count: 1, size: '2 kB' }))).toBeDefined();

		await user.click(screen.getByRole('combobox', { name: i18n.t('trash.sortLabel') }));
		await user.click(screen.getByRole('option', { name: i18n.t('trash.sorts.largest') }));

		await vi.waitFor(() =>
			expect(
				api.requests
					.filter((request) => request.path === API_PATHS.trash)
					.at(-1)
					?.query.get('sort'),
			).toBe('largest'),
		);
		await vi.waitFor(() => expect(router.state.location.search).toBe('?sort=largest'));
	});

	it('shows a trashed file before deciding, through its own short link, and restores it from there', async () => {
		const routes = {
			[`GET ${fillPath(API_PATHS.trashFileDownload, { fileId: REPORT.id })}`]: () =>
				okResponse({ url: 'http://storage.test/x.pdf', expiresAt: '2026-10-28T12:05:00.000Z' }),
		};
		const api = mockTrash([], routes);

		renderRoute(ROUTES.trash);

		const user = userEvent.setup();

		await user.click(
			await screen.findByRole('button', { name: i18n.t('trash.previewLabel', { name: 'relatório.pdf' }) }),
		);

		const dialog = screen.getByRole('dialog', { name: 'relatório.pdf' });

		await user.click(within(dialog).getByRole('button', { name: i18n.t('trash.restore') }));

		expect(screen.queryByRole('dialog', { name: 'relatório.pdf' })).toBeNull();
		await vi.waitFor(() =>
			expect(findRequest(api, 'POST', API_PATHS.trashRestore)?.body).toEqual({ items: [{ batchId: REPORT_BATCH }] }),
		);
	});

	it('restores one item from its own button', async () => {
		const api = mockTrash();

		renderRoute(ROUTES.trash);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('trash.restoreLabel', { name: 'Notas' }) }));

		expect(await screen.findByText(i18n.t('trash.toasts.restored', { count: 1 }))).toBeDefined();
		expect(restoreBodies(api)).toEqual([{ items: [{ batchId: NOTES_BATCH }] }]);
		// Back in one folder: the toast leads there.
		expect(screen.getByRole('button', { name: i18n.t('toast.goToFolder') })).toBeDefined();
	});

	it('says, once restored, that the links the trash ended do not come back', async () => {
		const restored: MockRoutes = {
			[`POST ${API_PATHS.trashRestore}`]: () => okResponse({ items: [NOTES], revokedLinkCount: 1 }),
		};

		mockTrash([], restored);
		renderRoute(ROUTES.trash);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('trash.restoreLabel', { name: 'Notas' }) }));

		expect(
			await screen.findByText(
				`${i18n.t('trash.toasts.restored', { count: 1 })} ${i18n.t('trash.toasts.linksStayEnded', { count: 1 })}`,
			),
		).toBeDefined();
	});

	it('deletes the selected items for good once confirmed, from the bar at the foot', async () => {
		const api = mockTrash();

		renderRoute(ROUTES.trash);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('checkbox', { name: /Notas/ }));
		await user.click(
			within(screen.getByRole('region', { name: i18n.t('bulk.label') })).getByRole('button', {
				name: i18n.t('trash.deleteForever.open'),
			}),
		);

		const dialog = await screen.findByRole('dialog', { name: i18n.t('trash.deleteForever.title', { count: 1 }) });

		expect(within(dialog).getByText(/“Notas”, com tudo o que há dentro/)).toBeDefined();
		await user.click(within(dialog).getByRole('button', { name: i18n.t('trash.deleteForever.confirm') }));

		expect(await screen.findByText(i18n.t('trash.toasts.deleted', { count: 1 }))).toBeDefined();
		expect(
			api.requests.filter((request) => request.path === API_PATHS.trashDelete).map((request) => request.body),
		).toEqual([{ batchIds: [NOTES_BATCH] }]);
		expect(screen.queryByRole('region', { name: i18n.t('bulk.label') })).toBeNull();
	});

	it('clears the selection with Escape', async () => {
		mockTrash();
		renderRoute(ROUTES.trash);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('checkbox', { name: /Notas/ }));
		await user.keyboard('{Escape}');

		expect(screen.queryByRole('region', { name: i18n.t('bulk.label') })).toBeNull();
		expect((screen.getByRole('checkbox', { name: /Notas/ }) as HTMLInputElement).checked).toBe(false);
	});

	it('asks about each conflict, and "apply to all" settles the rest with one answer', async () => {
		const api = mockTrash(BOTH_CONFLICTS);

		renderRoute(ROUTES.trash);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('checkbox', { name: /Notas/ }));
		await user.click(screen.getByRole('checkbox', { name: /relatório\.pdf/ }));
		await user.click(
			within(screen.getByRole('region', { name: i18n.t('bulk.label') })).getByRole('button', {
				name: i18n.t('trash.restore'),
			}),
		);

		const dialog = await screen.findByRole('dialog', { name: i18n.t('trash.conflict.title') });
		const applyToAll = within(dialog).getByRole('button', { name: i18n.t('trash.conflict.applyToAll', { count: 2 }) });

		expect(within(dialog).getByText(i18n.t('trash.conflict.progress', { current: 1, total: 2 }))).toBeDefined();
		expect(
			within(dialog).getByText(
				i18n.t('trash.conflict.message.folder', { name: 'Notas', folder: i18n.t('folders.rootName') }),
			),
		).toBeDefined();

		await user.click(applyToAll);
		expect(applyToAll.getAttribute('aria-pressed')).toBe('true');
		await user.click(within(dialog).getByRole('button', { name: i18n.t('trash.conflict.rename') }));

		expect(await screen.findByText(i18n.t('trash.toasts.restored', { count: 2 }))).toBeDefined();
		expect(restoreBodies(api).at(-1)).toEqual({
			items: [
				{ batchId: NOTES_BATCH, resolution: 'rename' },
				{ batchId: REPORT_BATCH, resolution: 'rename' },
			],
		});
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('takes a different answer for each conflict when "apply to all" is off', async () => {
		const api = mockTrash(BOTH_CONFLICTS);

		renderRoute(ROUTES.trash);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('checkbox', { name: /Notas/ }));
		await user.click(screen.getByRole('checkbox', { name: /relatório\.pdf/ }));
		await user.click(
			within(screen.getByRole('region', { name: i18n.t('bulk.label') })).getByRole('button', {
				name: i18n.t('trash.restore'),
			}),
		);
		await user.click(await screen.findByRole('button', { name: i18n.t('trash.conflict.rename') }));

		expect(await screen.findByText(i18n.t('trash.conflict.progress', { current: 2, total: 2 }))).toBeDefined();
		expect(screen.queryByRole('button', { name: /Aplicar a todos/ })).toBeNull();
		await user.click(screen.getByRole('button', { name: i18n.t('trash.conflict.overwrite') }));

		await screen.findByText(i18n.t('trash.toasts.restored', { count: 2 }));
		expect(restoreBodies(api).at(-1)).toEqual({
			items: [
				{ batchId: NOTES_BATCH, resolution: 'rename' },
				{ batchId: REPORT_BATCH, resolution: 'overwrite' },
			],
		});
	});

	it('restores nothing when the conflict dialog is cancelled', async () => {
		const api = mockTrash(BOTH_CONFLICTS);

		renderRoute(ROUTES.trash);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('trash.restoreLabel', { name: 'Notas' }) }));
		await user.click(await screen.findByRole('button', { name: i18n.t('trash.conflict.cancel') }));

		expect(screen.queryByRole('dialog')).toBeNull();
		expect(restoreBodies(api)).toHaveLength(1);
	});

	it('empties the trash only after confirming', async () => {
		const api = mockTrash();

		renderRoute(ROUTES.trash);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('trash.empty.open') }));

		const dialog = screen.getByRole('dialog', { name: i18n.t('trash.empty.title') });

		expect(api.requests.some((request) => request.path === API_PATHS.trashEmpty)).toBe(false);
		await user.click(within(dialog).getByRole('button', { name: i18n.t('trash.empty.confirm') }));

		expect(await screen.findByText(i18n.t('trash.toasts.emptied', { count: 3 }))).toBeDefined();
	});

	it('deletes for good once when the confirmation is clicked twice', async () => {
		const api = mockTrash();

		renderRoute(ROUTES.trash);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('checkbox', { name: /Notas/ }));
		await user.click(
			within(screen.getByRole('region', { name: i18n.t('bulk.label') })).getByRole('button', {
				name: i18n.t('trash.deleteForever.open'),
			}),
		);

		const dialog = await screen.findByRole('dialog', { name: i18n.t('trash.deleteForever.title', { count: 1 }) });

		// Both clicks land before the first answer, as a real double click does on a real network.
		await userEvent
			.setup({ delay: null })
			.dblClick(within(dialog).getByRole('button', { name: i18n.t('trash.deleteForever.confirm') }));

		expect(await screen.findByText(i18n.t('trash.toasts.deleted', { count: 1 }))).toBeDefined();
		expect(api.requests.filter((request) => request.path === API_PATHS.trashDelete)).toHaveLength(1);
		expect(screen.getAllByText(i18n.t('trash.toasts.deleted', { count: 1 }))).toHaveLength(1);
	});

	it('empties the trash once when the confirmation is clicked twice', async () => {
		const api = mockTrash();

		renderRoute(ROUTES.trash);

		await userEvent.setup().click(await screen.findByRole('button', { name: i18n.t('trash.empty.open') }));

		const dialog = screen.getByRole('dialog', { name: i18n.t('trash.empty.title') });

		await userEvent
			.setup({ delay: null })
			.dblClick(within(dialog).getByRole('button', { name: i18n.t('trash.empty.confirm') }));

		expect(await screen.findByText(i18n.t('trash.toasts.emptied', { count: 3 }))).toBeDefined();
		expect(api.requests.filter((request) => request.path === API_PATHS.trashEmpty)).toHaveLength(1);
	});

	it('says when the trash is empty', async () => {
		mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${API_PATHS.trash}`]: () => okResponse({ items: [], nextCursor: null }),
		});
		renderRoute(ROUTES.trash);

		expect(await screen.findByText(i18n.t('trash.isEmpty'))).toBeDefined();
	});

	it('has no automatically detectable accessibility violations with the conflict dialog open', async () => {
		mockTrash(BOTH_CONFLICTS);
		renderRoute(ROUTES.trash);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('trash.restoreLabel', { name: 'Notas' }) }));
		await screen.findByRole('dialog');
		await expectNoAxeViolations();
	});
});

describe('moving to the trash from a folder', () => {
	it('sends the item to the trash and says so', async () => {
		const api = mockDrive({
			extraRoutes: {
				[`POST ${fillPath(API_PATHS.nodeTrash, { nodeId: WORK.id })}`]: () =>
					okResponse({ batchId: NOTES_BATCH, revokedLinkCount: 0 }),
			},
		});

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'Trabalho', i18n.t('folders.trash'));

		expect(await screen.findByText(i18n.t('trash.toasts.trashed', { name: 'Trabalho' }))).toBeDefined();
		expect(
			api.requests.some(
				(request) => request.method === 'POST' && request.path === fillPath(API_PATHS.nodeTrash, { nodeId: WORK.id }),
			),
		).toBe(true);
	});

	it('reports a failure in a toast', async () => {
		mockDrive({
			extraRoutes: {
				[`POST ${fillPath(API_PATHS.nodeTrash, { nodeId: WORK.id })}`]: () => errorResponse(500, 'internal_error'),
			},
		});
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'Trabalho', i18n.t('folders.trash'));

		expect(await screen.findByText(i18n.t('apiErrors.internal_error'))).toBeDefined();
	});

	it('takes the item out of the list before the API answers, and brings it back when the API refuses', async () => {
		mockDrive({
			extraRoutes: {
				[`POST ${fillPath(API_PATHS.nodeTrash, { nodeId: WORK.id })}`]: () => errorResponse(404, 'not_found'),
			},
		});

		const releaseTrash = holdRequests('POST');

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'Trabalho', i18n.t('folders.trash'));
		await vi.waitFor(() => expect(screen.queryByRole('row', { name: /Trabalho/ })).toBeNull());
		releaseTrash();

		expect(await screen.findByText(i18n.t('apiErrors.not_found'))).toBeDefined();
		expect(await screen.findByRole('row', { name: /Trabalho/ })).toBeDefined();
	});
});
