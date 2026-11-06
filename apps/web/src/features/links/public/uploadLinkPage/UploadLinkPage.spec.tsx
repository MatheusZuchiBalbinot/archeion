import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { API_PATHS, fillPath, publicUploadStartRequestSchema } from '@archeion/shared';

import { uploadLinkRoute } from '@/constants/archeion';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { installFakeStorage } from '@/test/fakeStorage';
import { errorResponse, mockApi, okResponse, type MockRoutes } from '@/test/mockApi';
import { findRequest, STORAGE_URL, UPLOAD_ID } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

const TOKEN = 'a'.repeat(43);
const STORAGE_ACCEPTED = 204;
const LINK = { folderName: 'Documentos do contador', requiresPassword: true, filesLeft: 10, expiresAt: '2026-11-30T12:00:00.000Z' };
const TICKET = { uploadId: UPLOAD_ID, name: 'recibo.pdf', url: STORAGE_URL, fields: { key: 'pending/x' }, expiresAt: '2026-10-31T12:00:00.000Z' };
const START_PATH = fillPath(API_PATHS.publicUploadLinkUploads, { token: TOKEN });

function linkRoutes(overrides: MockRoutes = {}): MockRoutes {
	return {
		[`GET ${API_PATHS.me}`]: () => errorResponse(401, 'unauthorized'),
		[`GET ${fillPath(API_PATHS.publicUploadLink, { token: TOKEN })}`]: () => okResponse(LINK),
		[`POST ${START_PATH}`]: () => okResponse(TICKET),
		[`POST ${fillPath(API_PATHS.publicUploadLinkComplete, { token: TOKEN, uploadId: UPLOAD_ID })}`]: () => okResponse({ name: 'recibo (2).pdf' }),
		...overrides,
	};
}

// The input stays hidden behind the "Choose files" button, so it has no role or label to query by.
function fileInput(): HTMLInputElement {
	const input = document.querySelector<HTMLInputElement>('input[type="file"]');

	if (input === null) {
		throw new Error('No file input on the page');
	}

	return input;
}

function pdfNamed(name: string): File {
	return new File(['%PDF-1.7 conteúdo'], name, { type: 'application/pdf' });
}

describe('UploadLinkPage', () => {
	it('sends a chosen file with the link’s password, says the name it got, and has no accessibility violations', async () => {
		installFakeStorage(STORAGE_ACCEPTED);

		const api = mockApi(linkRoutes());

		renderRoute(uploadLinkRoute(TOKEN));

		const user = userEvent.setup();

		expect(
			await screen.findByRole('heading', { level: 1, name: i18n.t('uploadLinks.public.heading', { name: 'Documentos do contador' }) }),
		).toBeDefined();
		await user.type(screen.getByLabelText(i18n.t('uploadLinks.public.passwordLabel')), 'confete');
		await user.upload(fileInput(), pdfNamed('recibo.pdf'));

		const row = (await screen.findByText(i18n.t('uploadLinks.public.doneAs', { name: 'recibo (2).pdf' }))).closest('li');

		expect(row).not.toBeNull();
		expect(within(row as HTMLElement).getByText('recibo.pdf')).toBeDefined();
		expect(publicUploadStartRequestSchema.parse(findRequest(api, 'POST', START_PATH)?.body).password).toBe('confete');
		await expectNoAxeViolations();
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

	it('stops at a wrong password, says so once at the field, and goes on once it is fixed', async () => {
		installFakeStorage(STORAGE_ACCEPTED);

		const api = mockApi(
			linkRoutes({
				[`POST ${START_PATH}`]: (request) => {
					const isRightPassword = publicUploadStartRequestSchema.parse(request.body).password === 'confete';

					return isRightPassword ? okResponse(TICKET) : errorResponse(401, 'share_password_invalid');
				},
			}),
		);

		renderRoute(uploadLinkRoute(TOKEN));

		const user = userEvent.setup();

		await screen.findByRole('heading', { level: 1 });
		await user.upload(fileInput(), [pdfNamed('recibo.pdf'), pdfNamed('nota.pdf')]);

		const password = screen.getByLabelText(i18n.t('uploadLinks.public.passwordLabel'));

		// Said once, at the field, and not again on every file.
		expect(await screen.findAllByText(i18n.t('uploadLinks.public.errors.password'))).toHaveLength(1);
		expect(password.getAttribute('aria-describedby')).toBe(screen.getByText(i18n.t('uploadLinks.public.errors.password')).id);
		expect(password.getAttribute('aria-invalid')).toBe('true');
		expect(document.activeElement).toBe(password);
		// The second file never left: the line waits for the password.
		expect(api.requests.filter((request) => request.path === START_PATH)).toHaveLength(1);

		await user.type(password, 'confete');
		await user.click(screen.getByRole('button', { name: i18n.t('uploadLinks.public.resume') }));

		expect(await screen.findAllByText(i18n.t('uploadLinks.public.doneAs', { name: 'recibo (2).pdf' }))).toHaveLength(2);
		expect(api.requests.filter((request) => request.path === START_PATH)).toHaveLength(3);
		expect(password.getAttribute('aria-invalid')).toBe('false');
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

	it('looks unavailable when the link is gone', async () => {
		mockApi(linkRoutes({ [`GET ${fillPath(API_PATHS.publicUploadLink, { token: TOKEN })}`]: () => errorResponse(404, 'not_found') }));
		renderRoute(uploadLinkRoute(TOKEN));

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('uploadLinks.public.unavailableHeading') })).toBeDefined();
	});
});
