import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
	API_PATHS,
	fillPath,
	folderBrowseRequestSchema,
	folderLinkDownloadRequestSchema,
	nodeIdSchema,
	type FolderBrowse,
} from '@archeion/shared';

import { folderLinkRoute } from '@/constants/archeion';
import { navigateTo } from '@/lib/navigation';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import {
	errorResponse,
	mockApi,
	okResponse,
	type MockRequest,
	type MockResponse,
	type MockRoutes,
} from '@/test/mockApi';
import { renderRoute } from '@/test/renderRoute';

vi.mock('@/lib/navigation', () => ({ navigateTo: vi.fn(() => true) }));

const TOKEN = 'c'.repeat(43);
const PASSWORD = 'segredo123';
const TRIP_ID = nodeIdSchema.parse('01900000-0000-7000-8000-0000000000f1');
const BEACH_ID = nodeIdSchema.parse('01900000-0000-7000-8000-0000000000f2');
const PLAN_ID = nodeIdSchema.parse('01900000-0000-7000-8000-0000000000f3');
const SIGNED_URL = 'https://storage.test/roteiro.pdf';
const DESCRIBE_PATH = fillPath(API_PATHS.publicFolderLink, { token: TOKEN });
const BROWSE_PATH = fillPath(API_PATHS.publicFolderLinkBrowse, { token: TOKEN });
const DOWNLOAD_PATH = fillPath(API_PATHS.publicFolderLinkDownload, { token: TOKEN });
const TRIP: FolderBrowse = {
	path: [{ id: TRIP_ID, name: 'Viagem' }],
	items: [
		{ kind: 'folder', id: BEACH_ID, name: 'Praia' },
		{
			kind: 'file',
			id: PLAN_ID,
			name: 'roteiro.pdf',
			sizeBytes: 4096,
			contentType: 'application/pdf',
			updatedAt: '2026-11-01T12:00:00.000Z',
		},
	],
	nextCursor: null,
};
const BEACH: FolderBrowse = {
	path: [
		{ id: TRIP_ID, name: 'Viagem' },
		{ id: BEACH_ID, name: 'Praia' },
	],
	items: [],
	nextCursor: null,
};

// The shared folder, or the beach under it, for `password` only when one is asked.
function browseFor(password: string | null): (request: MockRequest) => MockResponse {
	return function browse(request: MockRequest): MockResponse {
		const body = folderBrowseRequestSchema.parse(request.body);

		if (body.password !== password) {
			return errorResponse(401, 'share_password_invalid');
		}

		return okResponse(body.folderId === BEACH_ID ? BEACH : TRIP);
	};
}

function downloadFor(request: MockRequest): MockResponse {
	const body = folderLinkDownloadRequestSchema.parse(request.body);

	return body.fileId === PLAN_ID
		? okResponse({ download: { url: SIGNED_URL, expiresAt: '2026-11-01T12:05:00.000Z' } })
		: errorResponse(404, 'not_found');
}

function linkRoutes(overrides: MockRoutes = {}): MockRoutes {
	return {
		[`GET ${API_PATHS.me}`]: () => errorResponse(401, 'unauthorized'),
		[`GET ${DESCRIBE_PATH}`]: () => okResponse({ requiresPassword: false, name: 'Viagem' }),
		[`POST ${BROWSE_PATH}`]: browseFor(null),
		[`POST ${DOWNLOAD_PATH}`]: downloadFor,
		...overrides,
	};
}

describe('FolderLinkPage', () => {
	beforeEach(() => {
		vi.mocked(navigateTo).mockClear();
	});

	it('goes through the shared folder, into a subfolder and back, and downloads a file, with no accessibility violations', async () => {
		mockApi(linkRoutes());
		renderRoute(folderLinkRoute(TOKEN));

		const user = userEvent.setup();

		expect(await screen.findByRole('heading', { level: 1, name: 'Viagem' })).toBeDefined();

		const items = screen.getByRole('list', { name: i18n.t('folderLinks.public.items') });

		await expectNoAxeViolations();
		await user.click(
			within(items).getByRole('button', { name: i18n.t('folderLinks.public.download', { name: 'roteiro.pdf' }) }),
		);
		await vi.waitFor(() => expect(navigateTo).toHaveBeenCalledWith(SIGNED_URL));

		await user.click(within(items).getByRole('button', { name: 'Praia' }));

		const beachHeading = await screen.findByRole('heading', { level: 1, name: 'Praia' });

		expect(document.activeElement).toBe(beachHeading);
		expect(screen.getByText(i18n.t('folderLinks.public.empty'))).toBeDefined();

		const path = screen.getByRole('navigation', { name: i18n.t('folderLinks.public.path') });

		await user.click(within(path).getByRole('button', { name: 'Viagem' }));

		expect(await screen.findByRole('heading', { level: 1, name: 'Viagem' })).toBeDefined();
	});

	it('shows nothing of the folder before the right password', async () => {
		mockApi(
			linkRoutes({
				[`GET ${DESCRIBE_PATH}`]: () => okResponse({ requiresPassword: true }),
				[`POST ${BROWSE_PATH}`]: browseFor(PASSWORD),
			}),
		);
		renderRoute(folderLinkRoute(TOKEN));

		const user = userEvent.setup();
		const field = await screen.findByLabelText(i18n.t('shares.public.passwordLabel'));

		expect(
			screen.getByRole('heading', { level: 1, name: i18n.t('folderLinks.public.protectedHeading') }),
		).toBeDefined();
		expect(screen.queryByText('Viagem')).toBeNull();

		await user.type(field, 'errada123');
		await user.click(screen.getByRole('button', { name: i18n.t('shares.public.unlock') }));

		expect(await screen.findByText(i18n.t('shares.public.passwordWrong'))).toBeDefined();

		await user.clear(screen.getByLabelText(i18n.t('shares.public.passwordLabel')));
		await user.type(screen.getByLabelText(i18n.t('shares.public.passwordLabel')), PASSWORD);
		await user.click(screen.getByRole('button', { name: i18n.t('shares.public.unlock') }));

		expect(await screen.findByRole('heading', { level: 1, name: 'Viagem' })).toBeDefined();
	});

	it('reads as unavailable for a link that does not work', async () => {
		mockApi(linkRoutes({ [`GET ${DESCRIBE_PATH}`]: () => errorResponse(404, 'not_found') }));
		renderRoute(folderLinkRoute(TOKEN));

		expect(await screen.findByText(i18n.t('folderLinks.public.unavailable'))).toBeDefined();
	});
});
