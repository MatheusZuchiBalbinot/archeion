import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import { API_PATHS, fillApiPath } from '@archeion/shared';

import { ROUTES } from '@/constants/routes';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { file, okResponse, ROOT_FOLDER_ID, type MockApi, type MockRequest } from '@/test/mockApi';
import { mockDrive } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

const CHILDREN_PATH = fillApiPath(API_PATHS.folderChildren, { folderId: ROOT_FOLDER_ID });
const REPORT = file('01900000-0000-7000-8000-000000000031', ROOT_FOLDER_ID, 'relatorio.pdf', 2048);
const PHOTO = file('01900000-0000-7000-8000-000000000032', ROOT_FOLDER_ID, 'praia.jpg', 4096);

function lastChildrenRequest(api: MockApi): MockRequest | undefined {
	return api.requests.findLast((request) => request.path === CHILDREN_PATH);
}

// The listing narrows only when the filter asks for something the drive does not have.
function filteredRoute(request: MockRequest): ReturnType<typeof okResponse> {
	const isFiltered = request.query.has('q') || request.query.has('type');

	return okResponse({ items: isFiltered ? [] : [REPORT, PHOTO], nextCursor: null });
}

describe('Folder filters and groups', () => {
	it('asks the server for part of the name once typing pauses, and for a kind of item', async () => {
		const api = mockDrive({ files: [REPORT, PHOTO] });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await screen.findByText('relatorio.pdf');
		await user.type(screen.getByLabelText(i18n.t('folders.filter.label')), 'rel');
		await vi.waitFor(() => expect(lastChildrenRequest(api)?.query.get('q')).toBe('rel'));

		const typeFacet = screen.getByRole('combobox', { name: i18n.t('search.filters.type') });

		await user.click(typeFacet);
		await user.click(screen.getByRole('option', { name: i18n.t('search.filters.types.document') }));

		await vi.waitFor(() => expect(lastChildrenRequest(api)?.query.get('type')).toBe('document'));
		expect(typeFacet.textContent).toContain(i18n.t('search.filters.types.document'));
		expect(screen.getByRole('button', { name: i18n.t('folders.filter.clear') })).toBeDefined();
	});

	it('turns a kind off when it is picked again, back to the whole folder', async () => {
		const api = mockDrive({ files: [REPORT, PHOTO] });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await screen.findByText('relatorio.pdf');

		const typeFacet = screen.getByRole('combobox', { name: i18n.t('search.filters.type') });

		await user.click(typeFacet);
		await user.click(screen.getByRole('option', { name: i18n.t('search.filters.types.document') }));
		await vi.waitFor(() => expect(lastChildrenRequest(api)?.query.get('type')).toBe('document'));
		await user.click(typeFacet);
		await user.click(screen.getByRole('option', { name: i18n.t('search.filters.types.document') }));

		await vi.waitFor(() => expect(lastChildrenRequest(api)?.query.has('type')).toBe(false));
		expect(typeFacet.textContent).toContain(i18n.t('search.filters.anyType'));
		expect(screen.queryByRole('button', { name: i18n.t('folders.filter.clear') })).toBeNull();
	});

	it('asks the server once for a word typed quickly, not once per key', async () => {
		const api = mockDrive({ files: [REPORT, PHOTO] });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await screen.findByText('relatorio.pdf');
		await user.type(screen.getByLabelText(i18n.t('folders.filter.label')), 'relat');
		await vi.waitFor(() => expect(lastChildrenRequest(api)?.query.get('q')).toBe('relat'));

		const filteredRequests = api.requests.filter((request) => request.path === CHILDREN_PATH && request.query.has('q'));

		expect(filteredRequests).toHaveLength(1);
	});

	it('reads the filter from the address, says when nothing matches and clears it from the empty state', async () => {
		const api = mockDrive({ extraRoutes: { [`GET ${CHILDREN_PATH}`]: filteredRoute } });

		renderRoute(`${ROUTES.home}?filter=nada`);

		const user = userEvent.setup();

		expect(await screen.findByText(i18n.t('folders.filter.empty'))).toBeDefined();
		expect(screen.getByLabelText<HTMLInputElement>(i18n.t('folders.filter.label')).value).toBe('nada');
		// The empty state's own way out (the filter bar has the same button).
		const emptyState = (await screen.findByText(i18n.t('folders.filter.empty'))).closest<HTMLElement>('.state');

		await user.click(within(emptyState ?? document.body).getByRole('button', { name: i18n.t('folders.filter.clear') }));

		expect(await screen.findByText('relatorio.pdf')).toBeDefined();
		expect(lastChildrenRequest(api)?.query.has('q')).toBe(false);
	});

	it('groups the list by kind under heading rows, and remembers the choice', async () => {
		mockDrive({ files: [REPORT, PHOTO] });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await screen.findByText('relatorio.pdf');
		await user.click(screen.getByRole('combobox', { name: i18n.t('grouping.label') }));
		await user.click(screen.getByRole('option', { name: i18n.t('grouping.options.kind') }));

		const headings = screen.getAllByRole('rowheader').filter((cell) => cell.getAttribute('scope') === 'rowgroup');

		expect(headings.map((heading) => heading.textContent)).toEqual([
			`${i18n.t('grouping.kinds.folder')}2${i18n.t('grouping.count', { count: 2 })}`,
			`${i18n.t('grouping.kinds.document')}1${i18n.t('grouping.count', { count: 1 })}`,
			`${i18n.t('grouping.kinds.image')}1${i18n.t('grouping.count', { count: 1 })}`,
		]);
		expect(localStorage.getItem(STORAGE_KEYS.groupBy)).toBe('kind');
		await expectNoAxeViolations();
	});
});
