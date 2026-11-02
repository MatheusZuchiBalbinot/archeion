import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS, fillApiPath } from '@archeion/shared';

import { ROUTES } from '@/constants/routes';
import { file, okResponse, ROOT_FOLDER_ID } from '@/test/mockApi';
import { findRequest, HOME, mockDrive, WORK } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

const CONTRACT = file('01900000-0000-7000-8000-000000000020', ROOT_FOLDER_ID, 'contrato.pdf', 1536);
const NOTES = file('01900000-0000-7000-8000-000000000021', ROOT_FOLDER_ID, 'notas.txt', 12);

// The root lists, folders first then files by name: Casa, Trabalho, contrato.pdf, notas.txt.
async function renderRoot(): Promise<ReturnType<typeof mockDrive>> {
	const api = mockDrive({
		files: [CONTRACT, NOTES],
		extraRoutes: {
			[`POST ${fillApiPath(API_PATHS.nodeTrash, { nodeId: CONTRACT.id })}`]: () => okResponse({ batchId: '01900000-0000-7000-8000-0000000000aa' }),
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

		expect(screen.getByRole('dialog', { name: 'contrato.pdf' })).toBeDefined();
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
		expect(findRequest(api, 'POST', fillApiPath(API_PATHS.nodeTrash, { nodeId: CONTRACT.id }))).toBeDefined();
	});
});
