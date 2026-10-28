import { fireEvent, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { API_PATHS, fillApiPath, type FolderDto } from '@archeion/shared';

import { folderRoute, ROUTES } from '@/app/routes';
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
	type MockRequest,
	type MockResponse,
	type MockRoutes,
} from '@/test/mockApi';
import { renderRoute } from '@/test/renderRoute';

const WORK = folder('01900000-0000-7000-8000-000000000002', ROOT_FOLDER_ID, 'Trabalho');
const HOME = folder('01900000-0000-7000-8000-000000000003', ROOT_FOLDER_ID, 'Casa');
const ROOT = folder(ROOT_FOLDER_ID, null, '');
const createBodySchema = z.object({ parentId: z.string(), name: z.string() });
const updateBodySchema = z.object({ name: z.string().optional(), parentId: z.string().optional() });

type Tree = Map<string, FolderDto[]>;

/**
 * A small in-memory drive behind the mocked API: listings, paths, create, rename and move
 * change the same tree, so the page sees its own changes after refetching.
 */
function mockDrive(extraRoutes: MockRoutes = {}): MockApi {
	const tree: Tree = new Map([
		[ROOT_FOLDER_ID, [HOME, WORK]],
		[HOME.id, []],
		[WORK.id, []],
	]);
	const byId = new Map<string, FolderDto>([ROOT, HOME, WORK].map((item) => [item.id, item]));
	const routes: Record<string, (request: MockRequest) => MockResponse> = {
		[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
		[`POST ${API_PATHS.folders}`]: createInTree,
	};

	for (const id of byId.keys()) {
		routes[`GET ${fillApiPath(API_PATHS.folderChildren, { folderId: id })}`] = () => okResponse({ items: tree.get(id) ?? [], nextCursor: null });
		routes[`GET ${fillApiPath(API_PATHS.folderPath, { folderId: id })}`] = () => okResponse({ items: pathOf(id) });
		routes[`PATCH ${fillApiPath(API_PATHS.node, { nodeId: id })}`] = (request) => updateInTree(id, request);
	}

	function pathOf(id: string): FolderDto[] {
		const current = byId.get(id);

		if (current === undefined) {
			return [];
		}

		return current.parentId === null ? [current] : [...pathOf(current.parentId), current];
	}

	function createInTree(request: MockRequest): MockResponse {
		const { parentId, name } = createBodySchema.parse(request.body);
		const created = folder('01900000-0000-7000-8000-0000000000ff', parentId, name);

		tree.set(parentId, [...(tree.get(parentId) ?? []), created]);

		return { status: 201, body: created };
	}

	function updateInTree(id: string, request: MockRequest): MockResponse {
		const current = byId.get(id);
		const changes = updateBodySchema.parse(request.body);

		if (current === undefined || current.parentId === null) {
			return errorResponse(409, 'root_folder_immutable');
		}

		const destinationId = changes.parentId ?? current.parentId;
		const updated = folder(id, destinationId, changes.name ?? current.name);
		const remainingSiblings = (tree.get(current.parentId) ?? []).filter((item) => item.id !== id);

		tree.set(current.parentId, remainingSiblings);
		tree.set(destinationId, [...(tree.get(destinationId) ?? []), updated]);
		byId.set(id, updated);

		return okResponse(updated);
	}

	return mockApi({ ...routes, ...extraRoutes });
}

function findRequest(api: MockApi, method: string, path: string): MockRequest | undefined {
	return api.requests.find((request) => request.method === method && request.path === path);
}

describe('FolderPage', () => {
	it('shows the root as "Meus arquivos", with its subfolders as links', async () => {
		mockDrive();
		renderRoute(ROUTES.home);

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('folders.rootName') })).toBeDefined();
		expect((await screen.findByRole('link', { name: 'Trabalho' })).getAttribute('href')).toBe(folderRoute(WORK.id));
		expect(screen.getByRole('link', { name: 'Casa' })).toBeDefined();
		expect(document.title).toBe(`${i18n.t('folders.rootName')} · Archeion`);
	});

	it('shows the path to a subfolder, with the current one marked', async () => {
		mockDrive();
		renderRoute(folderRoute(WORK.id));

		const breadcrumbs = await screen.findByRole('navigation', { name: i18n.t('folders.breadcrumbLabel') });

		expect(within(breadcrumbs).getByRole('link', { name: i18n.t('folders.rootName') })).toBeDefined();
		expect(within(breadcrumbs).getByText('Trabalho').getAttribute('aria-current')).toBe('page');
		expect(screen.getByText(i18n.t('folders.empty'))).toBeDefined();
	});

	it('creates a folder, announces it and lists it', async () => {
		const api = mockDrive();

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('folders.newFolder') }));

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

		await user.click(await screen.findByRole('button', { name: i18n.t('folders.newFolder') }));

		const input = screen.getByLabelText(i18n.t('folders.nameDialog.nameLabel'));

		await user.type(input, 'a/b');
		await user.click(screen.getByRole('button', { name: i18n.t('folders.nameDialog.submitCreate') }));

		expect(input.getAttribute('aria-invalid')).toBe('true');
		expect(document.getElementById(input.getAttribute('aria-describedby') ?? '')?.textContent).toBe(i18n.t('folders.errors.invalidName'));
		expect(document.activeElement).toBe(input);
		expect(findRequest(api, 'POST', API_PATHS.folders)).toBeUndefined();
	});

	it('shows a name conflict next to the field and keeps the dialog open', async () => {
		mockDrive({ [`POST ${API_PATHS.folders}`]: () => errorResponse(409, 'name_conflict') });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('folders.newFolder') }));
		await user.type(screen.getByLabelText(i18n.t('folders.nameDialog.nameLabel')), 'trabalho');
		await user.click(screen.getByRole('button', { name: i18n.t('folders.nameDialog.submitCreate') }));

		expect(await screen.findByText(i18n.t('folders.errors.nameConflict'))).toBeDefined();
		expect(screen.getByRole('dialog')).toBeDefined();
	});

	it('reports an unexpected failure in a toast', async () => {
		mockDrive({ [`POST ${API_PATHS.folders}`]: () => errorResponse(500, 'internal_error') });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('folders.newFolder') }));
		await user.type(screen.getByLabelText(i18n.t('folders.nameDialog.nameLabel')), 'Contratos');
		await user.click(screen.getByRole('button', { name: i18n.t('folders.nameDialog.submitCreate') }));

		expect(await screen.findByText(i18n.t('folders.errors.generic'))).toBeDefined();
	});

	it.each([
		['pt-BR', 'Esta conta chegou ao limite de 10.000 itens.'],
		['en', 'This account has reached its limit of 10,000 items.'],
	] as const)('tells, in %s, that the item limit is reached', async (language, message) => {
		mockDrive({ [`POST ${API_PATHS.folders}`]: () => errorResponse(409, 'item_limit_reached') });
		await changeLanguage(language);
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('folders.newFolder') }));
		await user.type(screen.getByLabelText(i18n.t('folders.nameDialog.nameLabel')), 'Contratos');
		await user.click(screen.getByRole('button', { name: i18n.t('folders.nameDialog.submitCreate') }));

		expect(await screen.findByText(message)).toBeDefined();
	});

	it('renames a folder from its own button', async () => {
		const api = mockDrive();

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('folders.renameLabel', { name: 'Trabalho' }) }));

		const input = screen.getByLabelText(i18n.t('folders.nameDialog.nameLabel'));

		expect(input).toHaveProperty('value', 'Trabalho');
		await user.clear(input);
		await user.type(input, 'Emprego');
		await user.click(screen.getByRole('button', { name: i18n.t('folders.nameDialog.submitRename') }));

		expect(await screen.findByRole('link', { name: 'Emprego' })).toBeDefined();
		expect(findRequest(api, 'PATCH', fillApiPath(API_PATHS.node, { nodeId: WORK.id }))?.body).toEqual({ name: 'Emprego' });
	});

	it('moves a folder by opening the destination inside the dialog', async () => {
		const api = mockDrive();

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('folders.moveLabel', { name: 'Trabalho' }) }));

		const dialog = screen.getByRole('dialog', { name: i18n.t('folders.moveDialog.title', { name: 'Trabalho' }) });
		const moveHere = within(dialog).getByRole('button', { name: i18n.t('folders.moveDialog.submit') });

		// Already in the root: moving there would change nothing, and Trabalho itself is not offered.
		expect(moveHere).toHaveProperty('disabled', true);
		expect(within(dialog).queryByRole('button', { name: i18n.t('folders.moveDialog.open', { name: 'Trabalho' }) })).toBeNull();

		await user.click(await within(dialog).findByRole('button', { name: i18n.t('folders.moveDialog.open', { name: 'Casa' }) }));

		expect(await within(dialog).findByText(i18n.t('folders.moveDialog.location', { name: 'Casa' }))).toBeDefined();
		await user.click(moveHere);

		expect(await screen.findByText(i18n.t('folders.toasts.moved', { name: 'Trabalho' }))).toBeDefined();
		expect(findRequest(api, 'PATCH', fillApiPath(API_PATHS.node, { nodeId: WORK.id }))?.body).toEqual({ parentId: HOME.id });
		expect(screen.queryByRole('link', { name: 'Trabalho' })).toBeNull();
	});

	it('closes a dialog on Escape and gives the focus back to the button that opened it', async () => {
		mockDrive();
		renderRoute(ROUTES.home);

		const user = userEvent.setup();
		const opener = await screen.findByRole('button', { name: i18n.t('folders.newFolder') });

		await user.click(opener);
		// The browser turns Escape into `cancel` on a modal dialog; jsdom does not, so the test sends it.
		fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));

		expect(screen.queryByRole('dialog')).toBeNull();
		expect(document.activeElement).toBe(opener);
	});

	it('loads the next page only when asked', async () => {
		const firstPage = { items: [WORK], nextCursor: 'next-page' };
		const secondPage = { items: [HOME], nextCursor: null };
		const childrenPath = fillApiPath(API_PATHS.folderChildren, { folderId: ROOT_FOLDER_ID });
		const api = mockDrive({ [`GET ${childrenPath}`]: (request) => okResponse(request.query.get('cursor') === 'next-page' ? secondPage : firstPage) });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await screen.findByRole('link', { name: 'Trabalho' });
		expect(screen.queryByRole('link', { name: 'Casa' })).toBeNull();
		await user.click(screen.getByRole('button', { name: i18n.t('folders.loadMore') }));

		expect(await screen.findByRole('link', { name: 'Casa' })).toBeDefined();
		expect(screen.queryByRole('button', { name: i18n.t('folders.loadMore') })).toBeNull();
		expect(api.requests.filter((request) => request.path === childrenPath)).toHaveLength(2);
	});

	it('says so when the folder does not exist or is not the person', async () => {
		const missingId = '01900000-0000-7000-8000-0000000000ee';

		mockDrive({ [`GET ${fillApiPath(API_PATHS.folderPath, { folderId: missingId })}`]: () => errorResponse(404, 'not_found') });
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
		await user.click(screen.getByRole('button', { name: i18n.t('folders.moveLabel', { name: 'Trabalho' }) }));
		await screen.findByRole('button', { name: i18n.t('folders.moveDialog.open', { name: 'Casa' }) });
		await expectNoAxeViolations();
	});
});
