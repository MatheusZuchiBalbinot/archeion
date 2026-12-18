import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { API_PATHS, fillPath, publicUploadStartRequestSchema } from '@archeion/shared';

import { uploadLinkRoute } from '@/constants/archeion';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { installFakeStorage } from '@/test/fakeStorage';
import { errorResponse, mockApi, okResponse, type MockRoutes } from '@/test/mockApi';
import { findRequest, STORAGE_URL, UPLOAD_ID } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

const TOKEN = 'a'.repeat(43);
const STORAGE_ACCEPTED = 204;
const DETAILS = { folderName: 'Documentos do contador', filesLeft: 10, expiresAt: '2026-11-30T12:00:00.000Z' };
const OPEN_LINK = { ...DETAILS, requiresPassword: false };
const PROTECTED_LINK = { requiresPassword: true };
const PASSWORD = 'confete';
const TICKET = {
	uploadId: UPLOAD_ID,
	name: 'recibo.pdf',
	url: STORAGE_URL,
	fields: { key: 'pending/x' },
	expiresAt: '2026-10-31T12:00:00.000Z',
};
const LINK_PATH = fillPath(API_PATHS.publicUploadLink, { token: TOKEN });
const UNLOCK_PATH = fillPath(API_PATHS.publicUploadLinkUnlock, { token: TOKEN });
const START_PATH = fillPath(API_PATHS.publicUploadLinkUploads, { token: TOKEN });
const COMPLETE_PATH = fillPath(API_PATHS.publicUploadLinkComplete, { token: TOKEN, uploadId: UPLOAD_ID });
const UPLOAD_PATH = fillPath(API_PATHS.publicUploadLinkUpload, { token: TOKEN, uploadId: UPLOAD_ID });
const STORAGE_FAILED = 500;
// Past the automatic tries of a check that failed for a moment.
const AUTOMATIC_TRIES_MS = 5_000;

function linkRoutes(overrides: MockRoutes = {}): MockRoutes {
	return {
		[`GET ${API_PATHS.me}`]: () => errorResponse(401, 'unauthorized'),
		[`GET ${LINK_PATH}`]: () => okResponse(OPEN_LINK),
		[`POST ${START_PATH}`]: () => okResponse(TICKET),
		[`POST ${COMPLETE_PATH}`]: () => okResponse({ name: 'recibo (2).pdf' }),
		[`DELETE ${UPLOAD_PATH}`]: () => ({ status: 204, body: null }),
		...overrides,
	};
}

// A link behind a password, unlocked by `password` only.
function protectedLinkRoutes(overrides: MockRoutes = {}): MockRoutes {
	const unlock: MockRoutes = {
		[`GET ${LINK_PATH}`]: () => okResponse(PROTECTED_LINK),
		[`POST ${UNLOCK_PATH}`]: (request) =>
			hasPassword(request.body, PASSWORD) ? okResponse(DETAILS) : errorResponse(401, 'share_password_invalid'),
	};

	return linkRoutes({ ...unlock, ...overrides });
}

function hasPassword(body: unknown, password: string): boolean {
	return typeof body === 'object' && body !== null && 'password' in body && body.password === password;
}

// Read when a test runs: the messages load in the setup's beforeAll, after this file's top level.
function pageHeading(): string {
	return i18n.t('uploadLinks.public.heading', { name: DETAILS.folderName });
}

// Hidden behind the "Choose files" button, under the same name.
function fileInput(): HTMLInputElement {
	return screen.getByLabelText<HTMLInputElement>(i18n.t('uploadLinks.public.choose'));
}

function pdfNamed(name: string): File {
	return new File(['%PDF-1.7 conteúdo'], name, { type: 'application/pdf' });
}

describe('UploadLinkPage', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('sends a chosen file, says the name it got, and has no accessibility violations', async () => {
		installFakeStorage(STORAGE_ACCEPTED);

		const api = mockApi(linkRoutes());

		renderRoute(uploadLinkRoute(TOKEN));

		const user = userEvent.setup();

		expect(await screen.findByRole('heading', { level: 1, name: pageHeading() })).toBeDefined();
		await user.upload(fileInput(), pdfNamed('recibo.pdf'));

		const row = (await screen.findByText(i18n.t('uploadLinks.public.doneAs', { name: 'recibo (2).pdf' }))).closest(
			'li',
		);

		expect(row).not.toBeNull();
		expect(within(row as HTMLElement).getByText('recibo.pdf')).toBeDefined();
		expect(publicUploadStartRequestSchema.parse(findRequest(api, 'POST', START_PATH)?.body).password).toBeNull();
		await expectNoAxeViolations();
	});

	it('says nothing of where a protected link sends before the right password, then sends with it', async () => {
		installFakeStorage(STORAGE_ACCEPTED);

		const api = mockApi(protectedLinkRoutes());

		renderRoute(uploadLinkRoute(TOKEN));

		const user = userEvent.setup();
		const field = await screen.findByLabelText(i18n.t('shares.public.passwordLabel'));

		expect(
			screen.getByRole('heading', { level: 1, name: i18n.t('uploadLinks.public.protectedHeading') }),
		).toBeDefined();
		expect(screen.queryByText(/Documentos do contador/)).toBeNull();
		await expectNoAxeViolations();

		await user.type(field, 'errada');
		await user.click(screen.getByRole('button', { name: i18n.t('shares.public.unlock') }));

		expect(await screen.findByText(i18n.t('shares.public.passwordWrong'))).toBeDefined();

		await user.clear(field);
		await user.type(field, PASSWORD);
		await user.click(screen.getByRole('button', { name: i18n.t('shares.public.unlock') }));

		const heading = await screen.findByRole('heading', { level: 1, name: pageHeading() });

		await vi.waitFor(() => expect(document.activeElement).toBe(heading));
		await user.upload(fileInput(), pdfNamed('recibo.pdf'));
		await screen.findByText(i18n.t('uploadLinks.public.doneAs', { name: 'recibo (2).pdf' }));

		expect(publicUploadStartRequestSchema.parse(findRequest(api, 'POST', START_PATH)?.body).password).toBe(PASSWORD);
	});

	it('refuses a type the drive does not take before any request, as the drive’s own uploads do', async () => {
		const api = mockApi(linkRoutes());

		renderRoute(uploadLinkRoute(TOKEN));

		// The picker's own filter left aside: a file can still come in by drag and drop.
		const user = userEvent.setup({ applyAccept: false });

		await screen.findByRole('heading', { level: 1 });
		await user.upload(fileInput(), new File(['MZ'], 'programa.exe'));

		expect(await screen.findByText(i18n.t('uploadLinks.public.errors.type'))).toBeDefined();
		expect(findRequest(api, 'POST', START_PATH)).toBeUndefined();
	});

	it('says the service takes no new files when it holds all it may', async () => {
		mockApi(linkRoutes({ [`POST ${START_PATH}`]: () => errorResponse(503, 'storage_budget_spent') }));
		renderRoute(uploadLinkRoute(TOKEN));

		const user = userEvent.setup();

		await screen.findByRole('heading', { level: 1 });
		await user.upload(fileInput(), pdfNamed('recibo.pdf'));

		expect(await screen.findByText(i18n.t('uploadLinks.public.errors.serviceFull'))).toBeDefined();
	});

	// The owner changed the password after the page was unlocked: the files wait for the new one.
	it('stops at a password changed meanwhile, says so once at the field, and goes on once it is fixed', async () => {
		installFakeStorage(STORAGE_ACCEPTED);

		const newPassword = 'serpentina';
		const api = mockApi(
			protectedLinkRoutes({
				[`POST ${START_PATH}`]: (request) => {
					const isRightPassword = publicUploadStartRequestSchema.parse(request.body).password === newPassword;

					return isRightPassword ? okResponse(TICKET) : errorResponse(401, 'share_password_invalid');
				},
			}),
		);

		renderRoute(uploadLinkRoute(TOKEN));

		const user = userEvent.setup();

		await user.type(await screen.findByLabelText(i18n.t('shares.public.passwordLabel')), PASSWORD);
		await user.click(screen.getByRole('button', { name: i18n.t('shares.public.unlock') }));
		await screen.findByRole('heading', { level: 1, name: pageHeading() });
		await user.upload(fileInput(), [pdfNamed('recibo.pdf'), pdfNamed('nota.pdf')]);

		const password = await screen.findByLabelText(i18n.t('uploadLinks.public.passwordLabel'));

		// Said once, at the field, and not again on every file.
		expect(await screen.findAllByText(i18n.t('uploadLinks.public.errors.password'))).toHaveLength(1);
		expect(password.getAttribute('aria-describedby')).toBe(
			screen.getByText(i18n.t('uploadLinks.public.errors.password')).id,
		);
		expect(password.getAttribute('aria-invalid')).toBe('true');
		await vi.waitFor(() => expect(document.activeElement).toBe(password));
		// The second file never left: the line waits for the password.
		expect(api.requests.filter((request) => request.path === START_PATH)).toHaveLength(1);

		await user.clear(password);
		await user.type(password, newPassword);
		await user.click(screen.getByRole('button', { name: i18n.t('uploadLinks.public.resume') }));

		expect(await screen.findAllByText(i18n.t('uploadLinks.public.doneAs', { name: 'recibo (2).pdf' }))).toHaveLength(2);
		expect(api.requests.filter((request) => request.path === START_PATH)).toHaveLength(3);
		expect(screen.queryByLabelText(i18n.t('uploadLinks.public.passwordLabel'))).toBeNull();
	});

	it('says what went wrong with a file, and sends it again on request', async () => {
		installFakeStorage(STORAGE_ACCEPTED);

		let attempts = 0;
		const api = mockApi(
			linkRoutes({
				[`POST ${START_PATH}`]: () => {
					attempts += 1;

					return attempts === 1 ? errorResponse(429, 'rate_limited') : okResponse(TICKET);
				},
			}),
		);

		renderRoute(uploadLinkRoute(TOKEN));

		const user = userEvent.setup();

		await screen.findByRole('heading', { level: 1 });
		await user.upload(fileInput(), pdfNamed('recibo.pdf'));

		expect(await screen.findByText(i18n.t('uploadLinks.public.errors.generic'))).toBeDefined();

		await user.click(screen.getByRole('button', { name: i18n.t('uploadLinks.public.retry') }));

		expect(await screen.findByText(i18n.t('uploadLinks.public.doneAs', { name: 'recibo (2).pdf' }))).toBeDefined();
		expect(api.requests.filter((request) => request.path === START_PATH)).toHaveLength(2);
	});

	it('checks the same upload again when the check fails for a moment, without sending the file again', async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });

		const storage = installFakeStorage(STORAGE_ACCEPTED);
		let checks = 0;
		const api = mockApi(
			linkRoutes({
				[`POST ${COMPLETE_PATH}`]: () => {
					checks += 1;

					return checks <= 3 ? errorResponse(503, 'server_busy') : okResponse({ name: 'recibo (2).pdf' });
				},
			}),
		);

		renderRoute(uploadLinkRoute(TOKEN));

		const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

		await screen.findByRole('heading', { level: 1 });
		await user.upload(fileInput(), pdfNamed('recibo.pdf'));
		await vi.advanceTimersByTimeAsync(AUTOMATIC_TRIES_MS);
		await user.click(await screen.findByRole('button', { name: i18n.t('uploadLinks.public.retry') }));

		expect(await screen.findByText(i18n.t('uploadLinks.public.doneAs', { name: 'recibo (2).pdf' }))).toBeDefined();
		expect(checks).toBe(4);
		expect(api.requests.filter((request) => request.path === START_PATH)).toHaveLength(1);
		expect(storage.sent).toHaveLength(1);
	});

	it('gives the upload back when the file does not reach the storage, and starts afresh on retry', async () => {
		installFakeStorage(STORAGE_FAILED);

		const api = mockApi(linkRoutes());

		renderRoute(uploadLinkRoute(TOKEN));

		const user = userEvent.setup();

		await screen.findByRole('heading', { level: 1 });
		await user.upload(fileInput(), pdfNamed('recibo.pdf'));
		await user.click(await screen.findByRole('button', { name: i18n.t('uploadLinks.public.retry') }));

		await vi.waitFor(() => {
			expect(api.requests.filter((request) => request.path === START_PATH)).toHaveLength(2);
		});
		expect(findRequest(api, 'DELETE', UPLOAD_PATH)).toBeDefined();
	});

	it('looks unavailable when the link is gone', async () => {
		mockApi(linkRoutes({ [`GET ${LINK_PATH}`]: () => errorResponse(404, 'not_found') }));
		renderRoute(uploadLinkRoute(TOKEN));

		expect(
			await screen.findByRole('heading', { level: 1, name: i18n.t('uploadLinks.public.unavailableHeading') }),
		).toBeDefined();
	});
});
