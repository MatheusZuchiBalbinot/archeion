import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import { API_PATHS, fillPath, MAX_BULK_ITEMS, trashNodesRequestSchema, type FileDto } from '@archeion/shared';

import { ROUTES, STORAGE_KEYS, VIEW_MODE } from '@/constants/archeion';
import { loadPagesFirst } from '@/test/loadPagesFirst';
import { file, okResponse, ROOT_FOLDER_ID, type MockRoutes } from '@/test/mockApi';
import { findRequest, HOME, mockDrive, WORK } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';
import { pickRowAction } from '@/test/rowActions';

const CONTRACT = file('01900000-0000-7000-8000-000000000020', ROOT_FOLDER_ID, 'contrato.pdf', 1536);
const NOTES = file('01900000-0000-7000-8000-000000000021', ROOT_FOLDER_ID, 'notas.txt', 12);

// The root lists, folders first then files by name: Casa, Trabalho, contrato.pdf, notas.txt.
async function renderRoot(): Promise<ReturnType<typeof mockDrive>> {
	const api = mockDrive({
		files: [CONTRACT, NOTES],
		extraRoutes: {
			[`POST ${fillPath(API_PATHS.nodeTrash, { nodeId: CONTRACT.id })}`]: () =>
				okResponse({ batchId: '01900000-0000-7000-8000-0000000000aa', revokedLinkCount: 0 }),
			[`POST ${API_PATHS.nodesTrash}`]: () =>
				okResponse({ batchIds: ['01900000-0000-7000-8000-0000000000ab'], revokedLinkCount: 0 }),
		},
	});

	renderRoute(ROUTES.home);
	await screen.findByRole('link', { name: HOME.name });

	return api;
}

function nameOf(itemName: string): HTMLElement {
	return within(screen.getByRole('table')).getByRole(itemName.includes('.') ? 'button' : 'link', {
		name: itemName.includes('.') ? i18n.t('viewer.openLabel', { name: itemName }) : itemName,
	});
}

describe('the keyboard in a folder’s list', () => {
	loadPagesFirst([ROUTES.folder]);

	it('moves from item to item with the arrows, j and k, Home and End', async () => {
		await renderRoot();

		const user = userEvent.setup();

		nameOf(HOME.name).focus();
		await user.keyboard('{ArrowDown}');
		expect(document.activeElement).toBe(nameOf(WORK.name));
		await user.keyboard('j');
		expect(document.activeElement).toBe(nameOf('contrato.pdf'));
		await user.keyboard('k');
		expect(document.activeElement).toBe(nameOf(WORK.name));
		await user.keyboard('{End}');
		expect(document.activeElement).toBe(nameOf('notas.txt'));
		await user.keyboard('{Home}');
		expect(document.activeElement).toBe(nameOf(HOME.name));
	});

	it('previews a file with Space', async () => {
		await renderRoot();

		const user = userEvent.setup();

		nameOf('contrato.pdf').focus();
		await user.keyboard(' ');

		expect(await screen.findByRole('dialog', { name: 'contrato.pdf' })).toBeDefined();
	});

	it('jumps to the item whose name starts with what is typed, with single-key shortcuts off', async () => {
		localStorage.setItem(STORAGE_KEYS.shortcuts, 'off');
		await renderRoot();

		const user = userEvent.setup();

		nameOf(HOME.name).focus();
		await user.keyboard('no');
		expect(document.activeElement).toBe(nameOf('notas.txt'));
		// A space in the middle of a name belongs to it, and does not open the preview.
		await user.keyboard(' ');
		expect(screen.queryByRole('dialog')).toBeNull();
		expect(document.activeElement).toBe(nameOf('notas.txt'));
	});

	it('leaves the letters to their shortcuts while those are on', async () => {
		await renderRoot();

		const user = userEvent.setup();

		nameOf(HOME.name).focus();
		await user.keyboard('tr');
		expect(document.activeElement).toBe(nameOf(HOME.name));
	});

	it('selects with x, and all of them with Ctrl+A', async () => {
		await renderRoot();

		const user = userEvent.setup();

		nameOf(WORK.name).focus();
		await user.keyboard('x');
		expect(screen.getByText(i18n.t('bulk.selected', { count: 1 }))).toBeDefined();
		await user.keyboard('{Control>}a{/Control}');
		expect(screen.getByText(i18n.t('bulk.selected', { count: 4 }))).toBeDefined();
	});

	it('selects the run between two clicks when Shift is held', async () => {
		await renderRoot();

		const user = userEvent.setup();

		await user.click(screen.getByRole('checkbox', { name: i18n.t('bulk.select', { name: HOME.name }) }));
		await user.keyboard('{Shift>}');
		await user.click(screen.getByRole('checkbox', { name: i18n.t('bulk.select', { name: 'contrato.pdf' }) }));
		await user.keyboard('{/Shift}');

		expect(screen.getByText(i18n.t('bulk.selected', { count: 3 }))).toBeDefined();
	});

	it('sends the item to the trash with Delete, focus moving to the next one', async () => {
		const api = await renderRoot();
		const user = userEvent.setup();

		nameOf('contrato.pdf').focus();
		await user.keyboard('{Delete}');

		expect(document.activeElement).toBe(nameOf('notas.txt'));
		expect(await screen.findByText(i18n.t('trash.toasts.trashed', { name: 'contrato.pdf' }))).toBeDefined();
		expect(findRequest(api, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: CONTRACT.id }))).toBeDefined();
	});

	it('keeps the focus in the list when its menu sends an item to the trash, on the next item or the one before', async () => {
		const trashed = new Set<string>();
		const trashRoute = (node: FileDto): MockRoutes => ({
			[`POST ${fillPath(API_PATHS.nodeTrash, { nodeId: node.id })}`]: () => {
				trashed.add(node.id);

				return okResponse({ batchId: '01900000-0000-7000-8000-0000000000aa', revokedLinkCount: 0 });
			},
		});
		const listing: MockRoutes = {
			[`GET ${fillPath(API_PATHS.folderChildren, { folderId: ROOT_FOLDER_ID })}`]: () => {
				const items = [HOME, WORK, CONTRACT, NOTES].filter((node) => !trashed.has(node.id));

				return okResponse({ items, nextCursor: null, childCounts: { [HOME.id]: 0, [WORK.id]: 0 } });
			},
		};

		mockDrive({ files: [CONTRACT, NOTES], extraRoutes: { ...listing, ...trashRoute(CONTRACT), ...trashRoute(NOTES) } });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'contrato.pdf', i18n.t('folders.trash'));
		await screen.findByText(i18n.t('trash.toasts.trashed', { name: 'contrato.pdf' }));

		await vi.waitFor(() => expect(document.activeElement).toBe(nameOf('notas.txt')));

		await pickRowAction(user, 'notas.txt', i18n.t('folders.trash'));
		await screen.findByText(i18n.t('trash.toasts.trashed', { name: 'notas.txt' }));

		await vi.waitFor(() => expect(document.activeElement).toBe(nameOf(WORK.name)));
	});

	it('keeps the focus in the list when the selection bar sends the selected items to the trash', async () => {
		const trashed = new Set<string>();
		const routes: MockRoutes = {
			[`POST ${API_PATHS.nodesTrash}`]: (request) => {
				trashNodesRequestSchema.parse(request.body).nodeIds.forEach((id) => trashed.add(id));

				return okResponse({ batchIds: ['01900000-0000-7000-8000-0000000000ab'], revokedLinkCount: 0 });
			},
			[`GET ${fillPath(API_PATHS.folderChildren, { folderId: ROOT_FOLDER_ID })}`]: () => {
				const items = [HOME, WORK, CONTRACT, NOTES].filter((node) => !trashed.has(node.id));

				return okResponse({ items, nextCursor: null, childCounts: { [HOME.id]: 0, [WORK.id]: 0 } });
			},
		};

		mockDrive({ files: [CONTRACT, NOTES], extraRoutes: routes });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('checkbox', { name: i18n.t('bulk.select', { name: WORK.name }) }));
		await user.click(screen.getByRole('checkbox', { name: i18n.t('bulk.select', { name: 'contrato.pdf' }) }));
		await user.click(screen.getByRole('button', { name: i18n.t('bulk.trash') }));
		await screen.findByText(i18n.t('bulk.toasts.trashed', { count: 2 }));

		await vi.waitFor(() => expect(document.activeElement).toBe(nameOf('notas.txt')));
	});

	it('keeps the focus in the list when the move dialog takes the item out of the folder', async () => {
		mockDrive({ files: [CONTRACT, NOTES] });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'contrato.pdf', i18n.t('folders.move'));

		const dialog = screen.getByRole('dialog', { name: i18n.t('folders.moveDialog.title', { name: 'contrato.pdf' }) });

		await user.click(
			await within(dialog).findByRole('button', { name: i18n.t('folders.moveDialog.open', { name: HOME.name }) }),
		);
		await within(dialog).findByText(i18n.t('folders.moveDialog.location', { name: HOME.name }));
		await user.click(within(dialog).getByRole('button', { name: i18n.t('folders.moveDialog.submit') }));
		await screen.findByText(i18n.t('folders.toasts.moved.file', { name: 'contrato.pdf' }));

		await vi.waitFor(() => expect(document.activeElement).toBe(nameOf('notas.txt')));
	});

	it('sends the item to the trash with Backspace too', async () => {
		const api = await renderRoot();
		const user = userEvent.setup();

		nameOf('contrato.pdf').focus();
		await user.keyboard('{Backspace}');

		expect(await screen.findByText(i18n.t('trash.toasts.trashed', { name: 'contrato.pdf' }))).toBeDefined();
		expect(findRequest(api, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: CONTRACT.id }))).toBeDefined();
	});

	it('sends the selection to the trash with Delete, not the item under focus', async () => {
		const api = await renderRoot();
		const user = userEvent.setup();

		nameOf(HOME.name).focus();
		await user.keyboard('x');
		await user.keyboard('{ArrowDown}');
		await user.keyboard('x');
		await user.keyboard('{End}');
		await user.keyboard('{Delete}');

		const request = findRequest(api, 'POST', API_PATHS.nodesTrash);

		expect(request?.body).toEqual({ nodeIds: [HOME.id, WORK.id] });
		expect(findRequest(api, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: NOTES.id }))).toBeUndefined();
		expect(await screen.findByText(i18n.t('bulk.toasts.trashed', { count: 2 }))).toBeDefined();
		// The focused item was not selected: it stays, and keeps the focus.
		expect(document.activeElement).toBe(nameOf('notas.txt'));
	});

	it('sends a selection longer than one request takes in runs, with one toast for all', async () => {
		const many = Array.from({ length: MAX_BULK_ITEMS + 30 }, (_, index) =>
			file(
				`01900000-0000-7000-8000-9${String(index).padStart(11, '0')}`,
				ROOT_FOLDER_ID,
				`n${String(index).padStart(3, '0')}.txt`,
				1,
			),
		);
		const trashed: MockRoutes = {
			[`POST ${API_PATHS.nodesTrash}`]: () =>
				okResponse({ batchIds: ['01900000-0000-7000-8000-0000000000ab'], revokedLinkCount: 0 }),
		};
		const api = mockDrive({ files: many, extraRoutes: trashed });

		// The grid: a list this long draws only the rows on screen, and jsdom has no screen.
		localStorage.setItem(STORAGE_KEYS.viewMode, VIEW_MODE.grid);
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		(await screen.findByRole('link', { name: HOME.name })).focus();
		await user.keyboard('{Control>}a{/Control}');
		await user.keyboard('{Delete}');

		const sizes = await vi.waitFor(() => {
			const runs = api.requests.filter((request) => request.method === 'POST' && request.path === API_PATHS.nodesTrash);

			expect(runs).toHaveLength(2);

			return runs.map((request) => trashNodesRequestSchema.parse(request.body).nodeIds.length);
		});

		expect(sizes).toEqual([MAX_BULK_ITEMS, many.length + 2 - MAX_BULK_ITEMS]);
		expect(await screen.findByText(i18n.t('bulk.toasts.trashed', { count: many.length + 2 }))).toBeDefined();
	});
});
