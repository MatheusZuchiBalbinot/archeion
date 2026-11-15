import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import {
	API_PATHS,
	fillPath,
	nodeLocationSchema,
	STALE_FILE_DAYS,
	type LocatedNode,
	type StorageInsights,
	type UsageResponse,
} from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { ANA, file, mockApi, okResponse, ROOT_FOLDER_ID, type MockRoutes } from '@/test/mockApi';
import { findRequest, HOME } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';
import { pickRowAction } from '@/test/rowActions';

// The assistant's page loads on demand: on a cold run beside the API's suites its import alone has
// taken more than the 5 s a query waits by default.
const ASSISTANT_PAGE_TIMEOUT = { timeout: 10_000 };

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
	unreadable: [CONTRACT_COPY],
	duplicates: [{ items: [CONTRACT, CONTRACT_COPY] }],
	byFolder: [
		{ folder: IN_HOME, bytes: 9_001_536 },
		{ folder: null, bytes: 1536 },
	],
	totals: { copiesBytes: 1536, copiesFiles: 1, staleBytes: 9_000_000, staleFiles: 1 },
};

const USAGE: UsageResponse = {
	usedBytes: 9_003_072,
	quotaBytes: 1_000_000_000,
	itemCount: 4,
	itemLimit: 10_000,
	aiRequestsToday: 0,
	aiRequestsPerDay: 100,
	trashBytes: 0,
	trashFiles: 0,
	versionBytes: 0,
	byContentType: [
		{ contentType: 'video/mp4', bytes: 9_000_000, files: 1 },
		{ contentType: 'application/pdf', bytes: 3072, files: 2 },
	],
};

// A signed-in person whose drive has a large old video and a contract kept twice; trashing the
// copy takes it off the page.
function storageRoutes(): MockRoutes {
	let insights = INSIGHTS;

	return {
		[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
		[`GET ${API_PATHS.storageInsights}`]: () => okResponse(insights),
		[`GET ${API_PATHS.meUsage}`]: () => okResponse(USAGE),
		[`POST ${fillPath(API_PATHS.nodeTrash, { nodeId: CONTRACT_COPY.node.id })}`]: () => {
			insights = { ...INSIGHTS, largest: [VIDEO, CONTRACT], duplicates: [] };

			return okResponse({ batchId: '01900000-0000-7000-8000-000000000099', revokedLinkCount: 0 });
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
		expect(within(screen.getByRole('region', { name: i18n.t('storagePage.unreadable.title') })).getByText('Contrato.pdf')).toBeDefined();
		await expectNoAxeViolations();
	});

	it('opens with what the space is made of and what the copies take, and hands the audit to the assistant', async () => {
		const routes: MockRoutes = {
			...storageRoutes(),
			[`POST ${API_PATHS.assistantMessages}`]: () => okResponse({ reply: 'Pronto.', proposals: [], toolCalls: ['storage_summary'] }),
		};
		const api = mockApi(routes);

		renderRoute(ROUTES.storage);

		const overview = await screen.findByRole('region', { name: i18n.t('storagePage.overview.title') });

		expect(within(overview).getByText(i18n.t('storage.categories.document'))).toBeDefined();
		expect(within(overview).getByText(i18n.t('storagePage.overview.files', { count: 2 }))).toBeDefined();
		expect(screen.getByText(i18n.t('storagePage.overview.reclaimable', { count: 1 }))).toBeDefined();

		const user = userEvent.setup();

		await user.click(screen.getByRole('button', { name: i18n.t('storagePage.audit.start') }));

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('assistant.title') }, ASSISTANT_PAGE_TIMEOUT)).toBeDefined();
		await vi.waitFor(() =>
			expect(JSON.stringify(findRequest(api, 'POST', API_PATHS.assistantMessages)?.body)).toContain(i18n.t('storagePage.audit.prompt')),
		);
	});

	it('selects files in any list, with each list’s "select all" kept to its own files', async () => {
		mockApi(storageRoutes());
		renderRoute(ROUTES.storage);

		const user = userEvent.setup();
		const copies = await screen.findByRole('region', { name: i18n.t('storagePage.duplicates.title') });

		await user.click(within(copies).getByRole('checkbox', { name: i18n.t('bulk.selectAll') }));

		expect(await screen.findByText(i18n.t('bulk.selected', { count: 2 }))).toBeDefined();

		const largest = screen.getByRole('region', { name: i18n.t('storagePage.largest.title') });

		// The copies are in the largest files too, so they show selected there; the video is not.
		expect(within(largest).getByRole('checkbox', { name: i18n.t('bulk.select', { name: 'viagem.mp4' }) })).toHaveProperty('checked', false);
		expect(within(largest).getByRole('checkbox', { name: i18n.t('bulk.select', { name: 'contrato.pdf' }) })).toHaveProperty('checked', true);

		await user.click(screen.getByRole('button', { name: i18n.t('details.toggle') }));

		const panel = screen.getByRole('region', { name: i18n.t('details.title') });

		expect(within(panel).getByRole('heading', { name: i18n.t('bulk.selected', { count: 2 }) })).toBeDefined();
		expect(within(panel).getByText(i18n.t('details.selection.files', { count: 2 }))).toBeDefined();
		expect(within(panel).getByText('Contrato.pdf')).toBeDefined();
	});

	it('sends a copy to the trash from its menu, and the copies list empties', async () => {
		const api = mockApi(storageRoutes());

		renderRoute(ROUTES.storage);

		const user = userEvent.setup();
		const copies = await screen.findByRole('region', { name: i18n.t('storagePage.duplicates.title') });

		await pickRowAction(user, 'Contrato.pdf', i18n.t('folders.trash'), copies);

		expect(await within(copies).findByText(i18n.t('storagePage.duplicates.empty'))).toBeDefined();
		expect(findRequest(api, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: CONTRACT_COPY.node.id }))).toBeDefined();
	});

	it('keeps only the newest of a group of copies, and leads from a figure to its list', async () => {
		const routes: MockRoutes = {
			...storageRoutes(),
			[`POST ${API_PATHS.nodesTrash}`]: () => okResponse({ batchIds: ['01900000-0000-7000-8000-000000000098'], revokedLinkCount: 0 }),
		};
		const api = mockApi(routes);

		renderRoute(ROUTES.storage);

		const user = userEvent.setup();
		const copies = await screen.findByRole('region', { name: i18n.t('storagePage.duplicates.title') });

		await user.click(within(copies).getByRole('button', { name: i18n.t('storagePage.duplicates.keepNewestLabel', { name: 'contrato.pdf' }) }));

		await vi.waitFor(() => expect(findRequest(api, 'POST', API_PATHS.nodesTrash)?.body).toEqual({ nodeIds: [CONTRACT_COPY.node.id] }));

		const staleLink = screen.getByRole('link', { name: new RegExp(i18n.t('storagePage.overview.stale', { count: 1, days: STALE_FILE_DAYS })) });

		await user.click(staleLink);
		expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: i18n.t('storagePage.stale.title') }));
	});

	it('counts the trash and the earlier versions apart, with the way to free them', async () => {
		const routes = {
			...storageRoutes(),
			[`GET ${API_PATHS.meUsage}`]: () => okResponse({ ...USAGE, trashBytes: 1536, trashFiles: 1, versionBytes: 3072 }),
		};

		mockApi(routes);
		renderRoute(ROUTES.storage);

		const apart = await screen.findByRole('list', { name: i18n.t('storagePage.overview.apart') });

		expect(within(apart).getByText(i18n.t('storagePage.overview.trash', { count: 1 }))).toBeDefined();
		expect(
			within(apart)
				.getByRole('link', { name: i18n.t('storagePage.overview.toTrash') })
				.getAttribute('href'),
		).toBe('/trash?sort=largest');
		expect(within(apart).getByText(i18n.t('storagePage.overview.versions'))).toBeDefined();
	});
});
