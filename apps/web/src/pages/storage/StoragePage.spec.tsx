import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS, fillApiPath, nodeLocationSchema, type LocatedNode, type StorageInsights } from '@archeion/shared';

import { ROUTES } from '@/app/routes';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { ANA, file, mockApi, okResponse, ROOT_FOLDER_ID, type MockRoutes } from '@/test/mockApi';
import { findRequest, HOME } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';
import { pickRowAction } from '@/test/rowActions';

const IN_HOME = { id: HOME.id, name: 'Casa', isRoot: false };
const AT_ROOT = nodeLocationSchema.parse({ id: ROOT_FOLDER_ID, name: '', isRoot: true });
const VIDEO: LocatedNode = {
	node: file('01900000-0000-7000-8000-000000000040', HOME.id, 'viagem.mp4', 9_000_000),
	location: IN_HOME,
	sharedUntil: null,
};
const CONTRACT: LocatedNode = {
	node: file('01900000-0000-7000-8000-000000000041', HOME.id, 'contrato.pdf', 1536),
	location: IN_HOME,
	sharedUntil: null,
};
const CONTRACT_COPY: LocatedNode = {
	node: file('01900000-0000-7000-8000-000000000042', ROOT_FOLDER_ID, 'Contrato.pdf', 1536),
	location: AT_ROOT,
	sharedUntil: null,
};
const INSIGHTS: StorageInsights = {
	largest: [VIDEO, CONTRACT, CONTRACT_COPY],
	stale: [VIDEO],
	duplicates: [{ items: [CONTRACT, CONTRACT_COPY] }],
	byFolder: [
		{ folder: IN_HOME, bytes: 9_001_536 },
		{ folder: null, bytes: 1536 },
	],
};

// A signed-in person whose drive has a large old video and a contract kept twice; trashing the
// copy takes it off the page.
function storageRoutes(): MockRoutes {
	let insights = INSIGHTS;

	return {
		[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
		[`GET ${API_PATHS.storageInsights}`]: () => okResponse(insights),
		[`POST ${fillApiPath(API_PATHS.nodeTrash, { nodeId: CONTRACT_COPY.node.id })}`]: () => {
			insights = { ...INSIGHTS, largest: [VIDEO, CONTRACT], duplicates: [] };

			return okResponse({ batchId: '01900000-0000-7000-8000-000000000099' });
		},
	};
}

describe('StoragePage', () => {
	it('shows the space of each folder, the largest files, the copies and what has been untouched', async () => {
		mockApi(storageRoutes());
		renderRoute(ROUTES.storage);

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('storagePage.title') })).toBeDefined();

		const byFolder = await screen.findByRole('region', { name: i18n.t('storagePage.byFolder.title') });

		expect(within(byFolder).getByRole('link', { name: 'Casa' }).getAttribute('href')).toContain(HOME.id);
		expect(within(byFolder).getByRole('link', { name: i18n.t('storagePage.byFolder.rootFiles') })).toBeDefined();

		const copies = screen.getByRole('region', { name: i18n.t('storagePage.duplicates.title') });

		expect(within(copies).getAllByRole('row')).toHaveLength(3);
		expect(within(screen.getByRole('region', { name: i18n.t('storagePage.stale.title') })).getByText('viagem.mp4')).toBeDefined();
		await expectNoAxeViolations();
	});

	it('sends a copy to the trash from its menu, and the copies list empties', async () => {
		const api = mockApi(storageRoutes());

		renderRoute(ROUTES.storage);

		const user = userEvent.setup();
		const copies = await screen.findByRole('region', { name: i18n.t('storagePage.duplicates.title') });

		await pickRowAction(user, 'Contrato.pdf', i18n.t('folders.trash'), copies);

		expect(await within(copies).findByText(i18n.t('storagePage.duplicates.empty'))).toBeDefined();
		expect(findRequest(api, 'POST', fillApiPath(API_PATHS.nodeTrash, { nodeId: CONTRACT_COPY.node.id }))).toBeDefined();
	});
});
