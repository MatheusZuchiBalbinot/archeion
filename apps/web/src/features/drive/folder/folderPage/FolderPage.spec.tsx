import { fireEvent, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import { API_PATHS, fillPath } from '@archeion/shared';

import { FLOATING_GAP_PX, folderRoute, ROUTES, STORAGE_KEYS } from '@/constants/archeion';
import { changeLanguage } from '@/i18n/i18n';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import {
	ANA,
	errorResponse,
	folder,
	mockApi,
	okResponse,
	ROOT_FOLDER_ID,
	type MockApi,
	type MockRoutes,
} from '@/test/mockApi';
import { CREATED_FOLDER_ID, findRequest, HOME, mockDrive, WORK } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';
import { openNewFolderDialog, pickRowAction } from '@/test/rowActions';

describe('FolderPage', () => {
	it('shows the root as "Meus arquivos", with its subfolders as links', async () => {
		mockDrive();
		renderRoute(ROUTES.home);

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('folders.rootName') })).toBeDefined();
		expect((await screen.findByRole('link', { name: 'Trabalho' })).getAttribute('href')).toBe(folderRoute(WORK.id));
		expect(screen.getByRole('link', { name: 'Casa' })).toBeDefined();
		expect(screen.queryByRole('navigation', { name: i18n.t('folders.breadcrumbLabel') })).toBeNull();
		expect(document.title).toBe(`${i18n.t('folders.rootName')} · Archeion`);
	});

	it('greets an empty drive with its first steps: upload, a new folder, the samples and the shortcuts', async () => {
		const api = mockApi({
			[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
			[`GET ${fillPath(API_PATHS.folderPath, { folderId: ROOT_FOLDER_ID })}`]: () =>
				okResponse({ items: [folder(ROOT_FOLDER_ID, null, '')] }),
			[`GET ${fillPath(API_PATHS.folderChildren, { folderId: ROOT_FOLDER_ID })}`]: () =>
				okResponse({ items: [], nextCursor: null, childCounts: {} }),
			[`POST ${API_PATHS.meSamples}`]: () => ({
				status: 201,
				body: folder('01900000-0000-7000-8000-0000000000d1', ROOT_FOLDER_ID, 'Exemplos'),
			}),
		});

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		expect(await screen.findByText(i18n.t('folders.rootEmpty.title'))).toBeDefined();
		// The size limit is said before a file is chosen, not only when one is refused.
		expect(screen.getByText(i18n.t('folders.rootEmpty.text', { maxSize: '100 MB' }))).toBeDefined();
		expect(screen.getAllByRole('button', { name: i18n.t('uploads.choose') }).length).toBeGreaterThan(0);

		await user.click(screen.getByRole('button', { name: i18n.t('folders.newFolder') }));
		expect(await screen.findByRole('dialog', { name: i18n.t('folders.nameDialog.createTitle') })).toBeDefined();
		await user.click(screen.getByRole('button', { name: i18n.t('folders.nameDialog.cancel') }));

		await user.click(screen.getByRole('button', { name: i18n.t('folders.rootEmpty.shortcuts') }));
		const help = await screen.findByRole('dialog', { name: i18n.t('shortcuts.title') });

		// Beside the keys, what each tool does, since only its own page says it otherwise.
		expect(within(help).getByText(i18n.t('shortcuts.tools.rewind.name'))).toBeDefined();
		expect(within(help).getByText(i18n.t('shortcuts.tools.trash.text', { days: 30 }))).toBeDefined();
		await user.click(within(help).getByRole('button', { name: i18n.t('viewer.close') }));

		await user.click(screen.getByRole('button', { name: i18n.t('samples.start') }));
		expect(await screen.findByText(i18n.t('samples.created', { name: 'Exemplos' }))).toBeDefined();
		expect(findRequest(api, 'POST', API_PATHS.meSamples)?.body).toEqual({ folderName: i18n.t('samples.folderName') });
	});

	it('shares a folder as an album: asks first, makes the collection, then offers its link', async () => {
		const collectPath = fillPath(API_PATHS.folderCollection, { folderId: HOME.id });
		const album = {
			id: '01900000-0000-7000-8000-0000000000c1',
			name: 'Casa',
			description: null,
			coverId: null,
			itemCount: 2,
			createdAt: '2026-11-04T12:00:00.000Z',
			updatedAt: '2026-11-04T12:00:00.000Z',
		};
		const extraRoutes: MockRoutes = {
			[`POST ${collectPath}`]: () => ({ status: 201, body: album }),
			[`GET ${fillPath(API_PATHS.collectionAlbumLinks, { collectionId: album.id })}`]: () => okResponse({ items: [] }),
		};
		const api = mockDrive({ extraRoutes });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'Casa', i18n.t('albums.share'));
		expect(findRequest(api, 'POST', collectPath)).toBeUndefined();
		await user.click(await screen.findByRole('button', { name: i18n.t('albums.fromFolder.confirm') }));

		expect(await screen.findByRole('dialog', { name: i18n.t('albums.dialog.title', { name: 'Casa' }) })).toBeDefined();
		expect(findRequest(api, 'POST', collectPath)).toBeDefined();
	});

	it('shows the path to a subfolder, with the current one marked', async () => {
		mockDrive();
		renderRoute(folderRoute(WORK.id));

		const breadcrumbs = await screen.findByRole('navigation', { name: i18n.t('folders.breadcrumbLabel') });

		expect(within(breadcrumbs).getByRole('link', { name: i18n.t('folders.rootName') })).toBeDefined();
		expect(within(breadcrumbs).getByText('Trabalho').getAttribute('aria-current')).toBe('page');
		expect(screen.getByText(i18n.t('folders.empty'))).toBeDefined();
	});

	it('tells how many items each folder holds, in place of a size', async () => {
		const notes = folder('01900000-0000-7000-8000-000000000032', WORK.id, 'Notas');

		mockDrive({ folders: [notes] });
		renderRoute(ROUTES.home);

		const workRow = await screen.findByRole('row', { name: /Trabalho/ });

		expect(within(workRow).getAllByText(i18n.t('folders.itemCount', { count: 1 })).length).toBeGreaterThan(0);
		expect(
			within(screen.getByRole('row', { name: /Casa/ })).getAllByText(i18n.t('folders.itemCount', { count: 0 })).length,
		).toBeGreaterThan(0);
	});

	it('points out the folder the person comes back from', async () => {
		mockDrive();
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('link', { name: 'Trabalho' }));

		const breadcrumbs = await screen.findByRole('navigation', { name: i18n.t('folders.breadcrumbLabel') });

		await user.click(within(breadcrumbs).getByRole('link', { name: i18n.t('folders.rootName') }));

		const workRow = await screen.findByRole('row', { name: /Trabalho/ });

		await vi.waitFor(() => expect(workRow.hasAttribute('data-spotlight')).toBe(true));
		expect(screen.getByRole('row', { name: /Casa/ }).hasAttribute('data-spotlight')).toBe(false);
		// The keyboard carries on from the folder it left, not from the page's top.
		expect(document.activeElement).toBe(within(workRow).getByRole('link', { name: 'Trabalho' }));
	});

	it('points out nothing when My files is opened from the sidebar, a fresh start rather than a way back', async () => {
		mockDrive();
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('link', { name: 'Trabalho' }));
		await screen.findByRole('navigation', { name: i18n.t('folders.breadcrumbLabel') });

		const sidebar = screen.getByRole('navigation', { name: i18n.t('nav.label') });

		await user.click(within(sidebar).getByRole('link', { name: i18n.t('folders.rootName') }));

		const workRow = await screen.findByRole('row', { name: /Trabalho/ });

		expect(workRow.hasAttribute('data-spotlight')).toBe(false);
	});

	it('marks My files as the current page inside any folder, as the folders are part of it', async () => {
		mockDrive();
		renderRoute(ROUTES.home);

		const user = userEvent.setup();
		const sidebar = await screen.findByRole('navigation', { name: i18n.t('nav.label') });
		const myFiles = within(sidebar).getByRole('link', { name: i18n.t('folders.rootName') });

		expect(myFiles.getAttribute('aria-current')).toBe('page');
		await user.click(await screen.findByRole('link', { name: 'Trabalho' }));
		await screen.findByRole('navigation', { name: i18n.t('folders.breadcrumbLabel') });
		expect(myFiles.getAttribute('aria-current')).toBe('page');
	});

	it('opens an item’s menu with a right click on its row, and leaves the browser’s own with Shift', async () => {
		mockDrive();
		renderRoute(ROUTES.home);

		const user = userEvent.setup();
		const workRow = await screen.findByRole('row', { name: /Trabalho/ });
		const actionsLabel = i18n.t('folders.actionsLabel', { name: 'Trabalho' });

		const withShift = fireEvent.contextMenu(workRow, { button: 2, clientX: 40, clientY: 60, shiftKey: true });

		expect(withShift).toBe(true);
		expect(screen.queryByRole('region', { name: actionsLabel })).toBeNull();

		const plain = fireEvent.contextMenu(workRow, { button: 2, clientX: 40, clientY: 60 });
		const menu = await screen.findByRole('region', { name: actionsLabel });

		// The browser's menu is kept away: the event was taken.
		expect(plain).toBe(false);
		expect(menu.style.top).toBe(`${String(60 + FLOATING_GAP_PX)}px`);
		await user.click(within(menu).getByRole('button', { name: i18n.t('folders.rename') }));
		expect(screen.getByRole('dialog')).toBeDefined();
	});

	it('opens the folder’s own menu on a right click on its free space, with New, details and its audit', async () => {
		mockDrive();
		renderRoute(ROUTES.home);

		const user = userEvent.setup();
		const table = await screen.findByRole('table');
		const taken = fireEvent.contextMenu(table, { button: 2, clientX: 200, clientY: 300 });
		const menu = await screen.findByRole('region', { name: i18n.t('folders.moreActions') });

		expect(taken).toBe(false);
		expect(menu.style.top).toBe(`${String(300 + FLOATING_GAP_PX)}px`);

		for (const label of [
			i18n.t('folders.newFolder'),
			i18n.t('uploads.choose'),
			i18n.t('bulk.selectAll'),
			i18n.t('details.title'),
			i18n.t('folders.audit'),
		]) {
			expect(within(menu).getByRole('button', { name: label })).toBeDefined();
		}

		await user.click(within(menu).getByRole('button', { name: i18n.t('bulk.selectAll') }));
		expect(
			within(screen.getByRole('region', { name: i18n.t('bulk.label') })).getByText(
				i18n.t('bulk.selected', { count: 2 }),
			),
		).toBeDefined();

		// All of it selected, the menu has nothing more to select.
		fireEvent.contextMenu(table, { button: 2, clientX: 200, clientY: 300 });
		expect(
			within(await screen.findByRole('region', { name: i18n.t('folders.moreActions') })).queryByRole('button', {
				name: i18n.t('bulk.selectAll'),
			}),
		).toBeNull();
	});

	it('keeps the browser’s menu on the filter field, and the item’s own menu on a row', async () => {
		mockDrive();
		renderRoute(ROUTES.home);

		const workRow = await screen.findByRole('row', { name: /Trabalho/ });

		expect(
			fireEvent.contextMenu(screen.getByRole('searchbox', { name: i18n.t('folders.filter.label') }), { button: 2 }),
		).toBe(true);
		fireEvent.contextMenu(workRow, { button: 2, clientX: 40, clientY: 60 });

		expect(
			await screen.findByRole('region', { name: i18n.t('folders.actionsLabel', { name: 'Trabalho' }) }),
		).toBeDefined();
		expect(screen.queryByRole('region', { name: i18n.t('folders.moreActions') })).toBeNull();
	});

	it('opens a folder’s audit: the activity of everything inside it, with the way back to all of it', async () => {
		const api = mockDrive({
			extraRoutes: { [`GET ${API_PATHS.activity}`]: () => okResponse({ items: [], nextCursor: null }) },
		});

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'Trabalho', i18n.t('folders.audit'));

		expect(await screen.findByText(i18n.t('activityPage.scope.folder', { name: 'Trabalho' }))).toBeDefined();
		await vi.waitFor(() =>
			expect(
				api.requests
					.filter((request) => request.path === API_PATHS.activity)
					.at(-1)
					?.query.get('folderId'),
			).toBe(WORK.id),
		);

		await user.click(screen.getByRole('button', { name: i18n.t('activityPage.scope.clear') }));

		expect(screen.queryByText(i18n.t('activityPage.scope.folder', { name: 'Trabalho' }))).toBeNull();
		await vi.waitFor(() =>
			expect(
				api.requests
					.filter((request) => request.path === API_PATHS.activity)
					.at(-1)
					?.query.get('folderId'),
			).toBeNull(),
		);
	});

	it('creates a folder, announces it and lists it', async () => {
		const api = mockDrive();

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await openNewFolderDialog(user);

		const dialog = screen.getByRole('dialog', { name: i18n.t('folders.nameDialog.createTitle') });

		await user.type(within(dialog).getByLabelText(i18n.t('folders.nameDialog.nameLabel')), '  Contratos ');
		await user.click(within(dialog).getByRole('button', { name: i18n.t('folders.nameDialog.submitCreate') }));

		expect(await screen.findByText(i18n.t('folders.toasts.created', { name: 'Contratos' }))).toBeDefined();
		expect(await screen.findByRole('link', { name: 'Contratos' })).toBeDefined();
		expect(screen.queryByRole('dialog')).toBeNull();
		expect(findRequest(api, 'POST', API_PATHS.folders)?.body).toEqual({ parentId: ROOT_FOLDER_ID, name: 'Contratos' });
	});

	it('checks the name before calling the API, and links the error to the field', async () => {
		const api = mockDrive();

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await openNewFolderDialog(user);

		const input = screen.getByLabelText(i18n.t('folders.nameDialog.nameLabel'));

		await user.type(input, 'a/b');
		await user.click(screen.getByRole('button', { name: i18n.t('folders.nameDialog.submitCreate') }));

		expect(input.getAttribute('aria-invalid')).toBe('true');
		expect(document.getElementById(input.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
			i18n.t('folders.errors.invalidName'),
		);
		expect(document.activeElement).toBe(input);
		expect(findRequest(api, 'POST', API_PATHS.folders)).toBeUndefined();
	});

	it('shows a name conflict next to the field and keeps the dialog open', async () => {
		mockDrive({ extraRoutes: { [`POST ${API_PATHS.folders}`]: () => errorResponse(409, 'name_conflict') } });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await openNewFolderDialog(user);
		await user.type(screen.getByLabelText(i18n.t('folders.nameDialog.nameLabel')), 'trabalho');
		await user.click(screen.getByRole('button', { name: i18n.t('folders.nameDialog.submitCreate') }));

		expect(await screen.findByText(i18n.t('folders.errors.nameConflict'))).toBeDefined();
		expect(screen.getByRole('dialog')).toBeDefined();
	});

	it('reports an unexpected failure in a toast', async () => {
		mockDrive({ extraRoutes: { [`POST ${API_PATHS.folders}`]: () => errorResponse(500, 'internal_error') } });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await openNewFolderDialog(user);
		await user.type(screen.getByLabelText(i18n.t('folders.nameDialog.nameLabel')), 'Contratos');
		await user.click(screen.getByRole('button', { name: i18n.t('folders.nameDialog.submitCreate') }));

		expect(await screen.findByText(i18n.t('apiErrors.internal_error'))).toBeDefined();
	});

	it.each([
		['pt-BR', 'Esta conta chegou ao limite de 10.000 itens.'],
		['en', 'This account has reached its limit of 10,000 items.'],
	] as const)('tells, in %s, that the item limit is reached', async (language, message) => {
		mockDrive({ extraRoutes: { [`POST ${API_PATHS.folders}`]: () => errorResponse(409, 'item_limit_reached') } });
		await changeLanguage(language);
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await openNewFolderDialog(user);
		await user.type(screen.getByLabelText(i18n.t('folders.nameDialog.nameLabel')), 'Contratos');
		await user.click(screen.getByRole('button', { name: i18n.t('folders.nameDialog.submitCreate') }));

		expect(await screen.findByText(message)).toBeDefined();
	});

	it('renames a folder from its own button', async () => {
		const api = mockDrive();

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'Trabalho', i18n.t('folders.rename'));

		const input = screen.getByLabelText(i18n.t('folders.nameDialog.nameLabel'));

		const submit = screen.getByRole('button', { name: i18n.t('folders.nameDialog.submitRename') });

		// The same name, or none, leaves nothing to rename.
		expect(input).toHaveProperty('value', 'Trabalho');
		expect(submit.hasAttribute('disabled')).toBe(true);
		await user.clear(input);
		expect(submit.hasAttribute('disabled')).toBe(true);
		await user.type(input, 'Emprego');
		await user.click(submit);

		expect(await screen.findByRole('link', { name: 'Emprego' })).toBeDefined();
		expect(findRequest(api, 'PATCH', fillPath(API_PATHS.node, { nodeId: WORK.id }))?.body).toEqual({ name: 'Emprego' });

		// The toast takes it back to the name it had.
		await user.click(screen.getByRole('button', { name: i18n.t('toast.undo') }));

		expect(await screen.findByRole('link', { name: 'Trabalho' })).toBeDefined();
		expect(api.requests.filter((request) => request.method === 'PATCH').at(-1)?.body).toEqual({ name: 'Trabalho' });
	});

	it('moves a folder by opening the destination inside the dialog', async () => {
		const api = mockDrive();

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'Trabalho', i18n.t('folders.move'));

		const dialog = screen.getByRole('dialog', { name: i18n.t('folders.moveDialog.title', { name: 'Trabalho' }) });
		const moveHere = within(dialog).getByRole('button', { name: i18n.t('folders.moveDialog.submit') });

		const pathNavigation = { name: i18n.t('folders.moveDialog.pathLabel') };

		// Already in the root: moving there would change nothing, and Trabalho itself is not offered.
		// Nothing is above the root, so there is no way back to announce.
		expect(moveHere).toHaveProperty('disabled', true);
		expect(within(dialog).queryByRole('navigation', pathNavigation)).toBeNull();
		expect(
			within(dialog).queryByRole('button', { name: i18n.t('folders.moveDialog.open', { name: 'Trabalho' }) }),
		).toBeNull();

		await user.click(
			await within(dialog).findByRole('button', { name: i18n.t('folders.moveDialog.open', { name: 'Casa' }) }),
		);

		expect(await within(dialog).findByText(i18n.t('folders.moveDialog.location', { name: 'Casa' }))).toBeDefined();
		expect(within(dialog).getByRole('navigation', pathNavigation)).toBeDefined();
		await user.click(moveHere);

		expect(await screen.findByText(i18n.t('folders.toasts.moved.folder', { name: 'Trabalho' }))).toBeDefined();
		expect(findRequest(api, 'PATCH', fillPath(API_PATHS.node, { nodeId: WORK.id }))?.body).toEqual({
			parentId: HOME.id,
		});
		expect(screen.queryByRole('link', { name: 'Trabalho' })).toBeNull();

		// The toast also leads to where it went.
		await user.click(screen.getByRole('button', { name: i18n.t('toast.goToFolder') }));

		expect(await screen.findByRole('heading', { level: 1, name: 'Casa' })).toBeDefined();
	});

	it('makes a new folder from the move dialog and moves into it', async () => {
		const api = mockDrive();

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'Trabalho', i18n.t('folders.move'));

		const dialog = screen.getByRole('dialog', { name: i18n.t('folders.moveDialog.title', { name: 'Trabalho' }) });

		await user.click(within(dialog).getByRole('button', { name: i18n.t('folders.moveDialog.newFolder') }));
		await user.type(screen.getByRole('textbox', { name: i18n.t('folders.nameDialog.nameLabel') }), 'Arquivo morto');
		await user.click(screen.getByRole('button', { name: i18n.t('folders.nameDialog.submitCreate') }));

		expect(
			await within(dialog).findByText(i18n.t('folders.moveDialog.location', { name: 'Arquivo morto' })),
		).toBeDefined();
		await user.click(within(dialog).getByRole('button', { name: i18n.t('folders.moveDialog.submit') }));

		await vi.waitFor(() =>
			expect(findRequest(api, 'PATCH', fillPath(API_PATHS.node, { nodeId: WORK.id }))?.body).toEqual({
				parentId: CREATED_FOLDER_ID,
			}),
		);
	});

	it('finds a folder deep in the tree from the move dialog, without opening the ones above it', async () => {
		const notes = folder('01900000-0000-7000-8000-000000000031', HOME.id, 'Notas');
		const found = { node: notes, location: { id: HOME.id, name: 'Casa', isRoot: false }, sharedUntil: null };
		const routes = { [`GET ${API_PATHS.search}`]: () => okResponse({ items: [found], nextCursor: null }) };
		const api = mockDrive({ folders: [notes], extraRoutes: routes });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'Trabalho', i18n.t('folders.move'));

		const dialog = screen.getByRole('dialog', { name: i18n.t('folders.moveDialog.title', { name: 'Trabalho' }) });

		await user.type(within(dialog).getByLabelText(i18n.t('folders.moveDialog.searchLabel')), 'not');
		await user.click(
			await within(dialog).findByRole('button', {
				name: i18n.t('folders.moveDialog.openFound', { name: 'Notas', location: 'Casa' }),
			}),
		);

		expect(await within(dialog).findByText(i18n.t('folders.moveDialog.location', { name: 'Notas' }))).toBeDefined();
		expect(findRequest(api, 'GET', API_PATHS.search)?.query.get('type')).toBe('folder');

		await user.click(within(dialog).getByRole('button', { name: i18n.t('folders.moveDialog.submit') }));

		await vi.waitFor(() =>
			expect(findRequest(api, 'PATCH', fillPath(API_PATHS.node, { nodeId: WORK.id }))?.body).toEqual({
				parentId: notes.id,
			}),
		);
	});

	it('takes a folder back in time after showing what would change', async () => {
		const rewindPath = fillPath(API_PATHS.folderRewind, { folderId: WORK.id });
		const plan = {
			at: '2026-10-30T12:00:00.000Z',
			versions: [{ id: '01900000-0000-7000-8000-0000000000e1', name: 'roteiro.txt', kind: 'file' }],
			restores: [],
			removals: [{ id: '01900000-0000-7000-8000-0000000000e2', name: 'novo.txt', kind: 'file' }],
		};
		const jobId = '01900000-0000-7000-8000-0000000000f1';
		const routes = {
			[`GET ${rewindPath}`]: () => okResponse(plan),
			// Taken at once and run in the background; the page asks how it went.
			[`POST ${rewindPath}`]: () => ({ status: 202, body: { jobId } }),
			[`GET ${fillPath(API_PATHS.rewindJob, { jobId })}`]: () =>
				okResponse({ status: 'done', result: { versions: 1, restores: 0, removals: 1, skipped: 0 } }),
		};
		const api = mockDrive({ extraRoutes: routes });

		renderRoute(folderRoute(WORK.id));

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('folders.moreActions') }));
		await user.click(screen.getByRole('button', { name: i18n.t('rewind.action') }));

		const dialog = screen.getByRole('dialog', { name: i18n.t('rewind.title', { name: 'Trabalho' }) });

		await user.click(within(dialog).getByRole('button', { name: i18n.t('rewind.preview') }));

		expect(await within(dialog).findByText(i18n.t('rewind.versions', { count: 1 }))).toBeDefined();
		expect(within(dialog).getByText('novo.txt')).toBeDefined();
		expect(findRequest(api, 'GET', rewindPath)?.query.get('at')).toMatch(/^\d{4}-\d{2}-\d{2}T/);

		await user.click(within(dialog).getByRole('button', { name: i18n.t('rewind.apply') }));

		expect(await screen.findByText(i18n.t('rewind.done', { count: 2 }))).toBeDefined();
		// The plan as shown is all it changes.
		expect(findRequest(api, 'POST', rewindPath)?.body).toMatchObject({
			itemIds: [plan.versions[0]?.id, plan.removals[0]?.id],
		});
	});

	it('renames the folder open from its own menu, without going up', async () => {
		mockDrive();
		renderRoute(folderRoute(WORK.id));

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('folders.moreActions') }));
		await user.click(screen.getByRole('button', { name: i18n.t('folders.rename') }));

		const field = screen.getByRole('textbox', { name: i18n.t('folders.nameDialog.nameLabel') });

		await user.clear(field);
		await user.type(field, 'Emprego');
		await user.click(screen.getByRole('button', { name: i18n.t('folders.nameDialog.submitRename') }));

		expect(await screen.findByRole('heading', { level: 1, name: 'Emprego' })).toBeDefined();
	});

	it('closes a dialog on Escape and gives the focus back to the New button that opened it', async () => {
		mockDrive();
		renderRoute(ROUTES.home);

		const user = userEvent.setup();
		const opener = await screen.findByRole('button', { name: i18n.t('newMenu.label') });

		// Picking the action hands focus back to "New", where the dialog returns it.
		await openNewFolderDialog(user);
		// The browser turns Escape into `cancel` on a modal dialog; jsdom does not, so the test sends it.
		fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));

		expect(screen.queryByRole('dialog')).toBeNull();
		expect(document.activeElement).toBe(opener);
	});

	it('sorts from a column header, turns it around on a second click, and remembers the order', async () => {
		const api = mockDrive();

		renderRoute(ROUTES.home);

		const user = userEvent.setup();
		const modified = await screen.findByRole('button', { name: i18n.t('folders.columns.modified') });

		await user.click(modified);

		expect(
			screen.getByRole('columnheader', { name: i18n.t('folders.columns.modified') }).getAttribute('aria-sort'),
		).toBe('descending');
		await vi.waitFor(() => expect(lastChildrenQuery(api)).toEqual({ sort: 'modified', direction: 'desc' }));
		await user.click(modified);
		await vi.waitFor(() => expect(lastChildrenQuery(api)).toEqual({ sort: 'modified', direction: 'asc' }));
		expect(localStorage.getItem(STORAGE_KEYS.order)).toBe('modified:asc');
		expect(screen.getByRole('combobox', { name: i18n.t('sorting.label') }).textContent).toContain(
			i18n.t('sorting.options.modified.asc'),
		);
	});

	describe('with several items selected', () => {
		// One item from its row's menu, or several from the bulk bar in one request.
		function trashRoutes(): MockRoutes {
			const batchIds = ['01900000-0000-7000-8000-0000000000aa', '01900000-0000-7000-8000-0000000000ab'];
			const trashedOne = (nodeId: string) =>
				[
					`POST ${fillPath(API_PATHS.nodeTrash, { nodeId })}`,
					() => okResponse({ batchId: batchIds[0], revokedLinkCount: 0 }),
				] as const;

			return {
				...Object.fromEntries([trashedOne(WORK.id), trashedOne(HOME.id)]),
				[`POST ${API_PATHS.nodesTrash}`]: () => okResponse({ batchIds, revokedLinkCount: 0 }),
			};
		}

		it('selects every item, sends them to the trash at once and says how many went', async () => {
			const api = mockDrive({ extraRoutes: trashRoutes() });

			renderRoute(ROUTES.home);

			const user = userEvent.setup();

			await user.click(await screen.findByRole('checkbox', { name: i18n.t('bulk.selectAll') }));

			const bar = screen.getByRole('region', { name: i18n.t('bulk.label') });

			expect(within(bar).getByText(i18n.t('bulk.selected', { count: 2 }))).toBeDefined();
			await user.click(within(bar).getByRole('button', { name: i18n.t('bulk.trash') }));

			expect(await screen.findByText(i18n.t('bulk.toasts.trashed', { count: 2 }))).toBeDefined();
			// One request for all of them: they go together, or none does.
			expect(findRequest(api, 'POST', API_PATHS.nodesTrash)?.body).toEqual({ nodeIds: [HOME.id, WORK.id] });
		});

		it('brings them back from the trash with the toast’s Undo', async () => {
			const restore: MockRoutes = {
				[`POST ${API_PATHS.trashRestore}`]: () => okResponse({ items: [], revokedLinkCount: 0 }),
			};
			const api = mockDrive({ extraRoutes: { ...trashRoutes(), ...restore } });

			renderRoute(ROUTES.home);

			const user = userEvent.setup();

			await pickRowAction(user, 'Casa', i18n.t('folders.trash'));
			await user.click(await screen.findByRole('button', { name: i18n.t('toast.undo') }));

			expect(await screen.findByText(i18n.t('toast.undone'))).toBeDefined();
			expect(findRequest(api, 'POST', API_PATHS.trashRestore)?.body).toEqual({
				items: [{ batchId: '01900000-0000-7000-8000-0000000000aa' }],
			});
		});

		it('marks the select-all box as mixed while only some are selected, and clears on Escape', async () => {
			mockDrive();
			renderRoute(ROUTES.home);

			const user = userEvent.setup();

			await user.click(await screen.findByRole('checkbox', { name: i18n.t('bulk.select', { name: 'Casa' }) }));

			expect((screen.getByRole('checkbox', { name: i18n.t('bulk.selectAll') }) as HTMLInputElement).indeterminate).toBe(
				true,
			);
			expect(screen.getByRole('region', { name: i18n.t('bulk.label') })).toBeDefined();
			await user.keyboard('{Escape}');
			expect(screen.queryByRole('region', { name: i18n.t('bulk.label') })).toBeNull();
		});

		it('moves the selected items through the move dialog, which names how many', async () => {
			mockDrive();
			renderRoute(ROUTES.home);

			const user = userEvent.setup();

			await user.click(await screen.findByRole('checkbox', { name: i18n.t('bulk.selectAll') }));
			await user.click(screen.getByRole('button', { name: i18n.t('bulk.move') }));

			expect(screen.getByRole('dialog', { name: i18n.t('folders.moveDialog.titleMany', { count: 2 }) })).toBeDefined();
			// Both folders are moving, so neither is offered as the destination.
			expect(screen.getByText(i18n.t('folders.moveDialog.noSubfolders'))).toBeDefined();
		});
	});

	it('paints a folder with a color picked by name', async () => {
		const colorPath = fillPath(API_PATHS.folderColor, { folderId: HOME.id });
		const api = mockDrive({ extraRoutes: { [`PUT ${colorPath}`]: () => okResponse({ ...HOME, color: 'blue' }) } });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'Casa', i18n.t('folderColor.action'));

		const dialog = screen.getByRole('dialog', { name: i18n.t('folderColor.title', { name: 'Casa' }) });

		await user.click(within(dialog).getByRole('radio', { name: i18n.t('folderColor.colors.blue') }));
		await user.click(within(dialog).getByRole('button', { name: i18n.t('folderColor.apply') }));

		await vi.waitFor(() => expect(findRequest(api, 'PUT', colorPath)?.body).toEqual({ color: 'blue' }));
	});

	it('loads the next page only when asked', async () => {
		const firstPage = { items: [WORK], nextCursor: 'next-page', childCounts: {} };
		const secondPage = { items: [HOME], nextCursor: null, childCounts: {} };
		const childrenPath = fillPath(API_PATHS.folderChildren, { folderId: ROOT_FOLDER_ID });
		const api = mockDrive({
			extraRoutes: {
				[`GET ${childrenPath}`]: (request) =>
					okResponse(request.query.get('cursor') === 'next-page' ? secondPage : firstPage),
			},
		});

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await screen.findByRole('link', { name: 'Trabalho' });
		expect(screen.queryByRole('link', { name: 'Casa' })).toBeNull();
		await user.click(screen.getByRole('button', { name: i18n.t('folders.loadMore') }));

		expect(await screen.findByRole('link', { name: 'Casa' })).toBeDefined();
		expect(screen.queryByRole('button', { name: i18n.t('folders.loadMore') })).toBeNull();
		expect(api.requests.filter((request) => request.path === childrenPath)).toHaveLength(2);
	});

	it('offers the whole folder after selecting all of its loaded items, and takes every page', async () => {
		const firstPage = { items: [WORK], nextCursor: 'next-page', childCounts: {} };
		const secondPage = { items: [HOME], nextCursor: null, childCounts: {} };
		const childrenPath = fillPath(API_PATHS.folderChildren, { folderId: ROOT_FOLDER_ID });

		mockDrive({
			extraRoutes: {
				[`GET ${childrenPath}`]: (request) =>
					okResponse(request.query.get('cursor') === 'next-page' ? secondPage : firstPage),
			},
		});
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await screen.findByRole('link', { name: 'Trabalho' });
		await user.click(screen.getByRole('checkbox', { name: i18n.t('bulk.selectAll') }));

		const bar = screen.getByRole('region', { name: i18n.t('bulk.label') });

		expect(within(bar).getByText(i18n.t('bulk.onlyLoaded', { count: 1 }))).toBeDefined();
		await user.click(within(bar).getByRole('button', { name: i18n.t('bulk.selectWholeList') }));

		expect(await within(bar).findByText(i18n.t('bulk.selected', { count: 2 }))).toBeDefined();
		// The rows past the first ones are drawn in the background, a moment after the count.
		expect(await screen.findByRole('link', { name: 'Casa' })).toBeDefined();
		expect(within(bar).queryByRole('button', { name: i18n.t('bulk.selectWholeList') })).toBeNull();
	});

	it('makes a copy of a folder from its menu and says when all its files are there', async () => {
		const jobId = '01900000-0000-7000-8000-0000000000c7';
		const copyOfWork = { ...WORK, id: '01900000-0000-7000-8000-0000000000c8', name: 'Trabalho (2)' };
		const copying = { id: jobId, status: 'copying', totalFiles: 2, copiedFiles: 0, failedFiles: 0 };
		const done = { ...copying, status: 'done', copiedFiles: 2 };
		const api = mockDrive({
			extraRoutes: {
				[`POST ${fillPath(API_PATHS.nodeCopy, { nodeId: WORK.id })}`]: () => ({
					status: 202,
					body: { kind: 'folder', folder: copyOfWork, job: copying },
				}),
				[`GET ${fillPath(API_PATHS.copyJob, { jobId })}`]: () => okResponse(done),
			},
		});

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'Trabalho', i18n.t('copies.action'));

		expect(await screen.findByText(i18n.t('copies.toasts.folderStarted', { name: 'Trabalho (2)' }))).toBeDefined();
		expect(
			await screen.findByText(i18n.t('copies.toasts.folderCopied', { name: 'Trabalho (2)' }), {}, { timeout: 3000 }),
		).toBeDefined();
		expect(findRequest(api, 'POST', fillPath(API_PATHS.nodeCopy, { nodeId: WORK.id }))).toBeDefined();
	});

	it('says so when the folder does not exist or is not the person', async () => {
		const missingId = '01900000-0000-7000-8000-0000000000ee';

		mockDrive({
			extraRoutes: {
				[`GET ${fillPath(API_PATHS.folderPath, { folderId: missingId })}`]: () => errorResponse(404, 'not_found'),
			},
		});
		renderRoute(folderRoute(missingId));

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('folders.notFound') })).toBeDefined();
	});

	it('treats a malformed folder id as a missing page', async () => {
		mockDrive();
		renderRoute(folderRoute('not-a-uuid'));

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('notFound.heading') })).toBeDefined();
	});

	it('has no automatically detectable accessibility violations, with or without a dialog open', async () => {
		mockDrive();
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await screen.findByRole('link', { name: 'Trabalho' });
		await expectNoAxeViolations();
		await pickRowAction(user, 'Trabalho', i18n.t('folders.move'));
		await screen.findByRole('button', { name: i18n.t('folders.moveDialog.open', { name: 'Casa' }) });
		await expectNoAxeViolations();
	});
});

function lastChildrenQuery(api: MockApi): Record<string, string | null> | undefined {
	const childrenPath = fillPath(API_PATHS.folderChildren, { folderId: ROOT_FOLDER_ID });
	const request = api.requests.findLast((candidate) => candidate.path === childrenPath);

	return request === undefined
		? undefined
		: { sort: request.query.get('sort'), direction: request.query.get('direction') };
}
