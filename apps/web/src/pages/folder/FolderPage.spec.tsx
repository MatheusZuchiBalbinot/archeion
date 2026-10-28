import { fireEvent, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS, fillApiPath } from '@archeion/shared';

import { folderRoute, ROUTES } from '@/app/routes';
import { changeLanguage } from '@/i18n/i18n';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { errorResponse, okResponse, ROOT_FOLDER_ID } from '@/test/mockApi';
import { findRequest, HOME, mockDrive, WORK } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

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
		mockDrive({ extraRoutes: { [`POST ${API_PATHS.folders}`]: () => errorResponse(409, 'name_conflict') } });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('folders.newFolder') }));
		await user.type(screen.getByLabelText(i18n.t('folders.nameDialog.nameLabel')), 'trabalho');
		await user.click(screen.getByRole('button', { name: i18n.t('folders.nameDialog.submitCreate') }));

		expect(await screen.findByText(i18n.t('folders.errors.nameConflict'))).toBeDefined();
		expect(screen.getByRole('dialog')).toBeDefined();
	});

	it('reports an unexpected failure in a toast', async () => {
		mockDrive({ extraRoutes: { [`POST ${API_PATHS.folders}`]: () => errorResponse(500, 'internal_error') } });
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
		mockDrive({ extraRoutes: { [`POST ${API_PATHS.folders}`]: () => errorResponse(409, 'item_limit_reached') } });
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

		const pathNavigation = { name: i18n.t('folders.moveDialog.pathLabel') };

		// Already in the root: moving there would change nothing, and Trabalho itself is not offered.
		// Nothing is above the root, so there is no way back to announce.
		expect(moveHere).toHaveProperty('disabled', true);
		expect(within(dialog).queryByRole('navigation', pathNavigation)).toBeNull();
		expect(within(dialog).queryByRole('button', { name: i18n.t('folders.moveDialog.open', { name: 'Trabalho' }) })).toBeNull();

		await user.click(await within(dialog).findByRole('button', { name: i18n.t('folders.moveDialog.open', { name: 'Casa' }) }));

		expect(await within(dialog).findByText(i18n.t('folders.moveDialog.location', { name: 'Casa' }))).toBeDefined();
		expect(within(dialog).getByRole('navigation', pathNavigation)).toBeDefined();
		await user.click(moveHere);

		expect(await screen.findByText(i18n.t('folders.toasts.moved.folder', { name: 'Trabalho' }))).toBeDefined();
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
		const api = mockDrive({
			extraRoutes: { [`GET ${childrenPath}`]: (request) => okResponse(request.query.get('cursor') === 'next-page' ? secondPage : firstPage) },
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

	it('says so when the folder does not exist or is not the person', async () => {
		const missingId = '01900000-0000-7000-8000-0000000000ee';

		mockDrive({ extraRoutes: { [`GET ${fillApiPath(API_PATHS.folderPath, { folderId: missingId })}`]: () => errorResponse(404, 'not_found') } });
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
