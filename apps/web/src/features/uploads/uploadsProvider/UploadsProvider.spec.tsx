import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import { API_PATHS, fillPath } from '@archeion/shared';

import { ROUTES } from '@/constants/archeion';
import { installFakeStorage, installHeldStorage } from '@/test/fakeStorage';
import { errorResponse, file, okResponse, ROOT_FOLDER_ID, type MockApi, type MockResponse } from '@/test/mockApi';
import { mockDrive, UPLOAD_ID } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';

const STORAGE_ACCEPTED = 204;
const STORAGE_REFUSED = 403;
const NO_CONTENT = 204;
const COMPLETE_PATH = fillPath(API_PATHS.uploadComplete, { uploadId: UPLOAD_ID });
const DISCARD_PATH = fillPath(API_PATHS.upload, { uploadId: UPLOAD_ID });
const UPLOADED = file(UPLOAD_ID, ROOT_FOLDER_ID, 'relatório.pdf', 18);
// The first automatic try of the check waits a second before it goes.
const RETRY_TIMEOUT = { timeout: 5000 };

function pdfNamed(name: string): File {
	return new File(['%PDF-1.7 conteúdo'], name, { type: 'application/pdf' });
}

async function chooseFiles(...files: File[]): Promise<void> {
	await screen.findByRole('button', { name: i18n.t('newMenu.label') });
	await userEvent.setup().upload(screen.getByLabelText<HTMLInputElement>(i18n.t('uploads.choose')), files);
}

function countRequests(api: MockApi, method: string, path: string): number {
	return api.requests.filter((request) => request.method === method && request.path === path).length;
}

// Answers the check with each response in turn, the last one from then on.
function answersInTurn(...responses: ReadonlyArray<MockResponse>): () => MockResponse {
	let calls = 0;

	return () => {
		const response = responses[Math.min(calls, responses.length - 1)];

		calls += 1;

		if (response === undefined) {
			throw new Error('answersInTurn needs a response');
		}

		return response;
	};
}

/**
 * Requests to `path` wait until aborted, as a slow answer would, while the rest go to the mocked
 * API. Returns the way to let the later ones through.
 */
function holdRequestsTo(path: string): () => void {
	// Spying again returns the same spy: its current answer is what the rest goes to.
	const mocked = vi.mocked(globalThis.fetch).getMockImplementation();
	let isHolding = true;

	if (mocked === undefined) {
		throw new Error('holdRequestsTo needs the mocked API first');
	}

	const answer = mocked;

	function hold(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
		const isHeld = isHolding && typeof input === 'string' && input.startsWith(path);

		if (!isHeld) {
			return answer(input, init);
		}

		return new Promise((_resolve, reject) => {
			init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
		});
	}

	vi.spyOn(globalThis, 'fetch').mockImplementation(hold);

	return () => {
		isHolding = false;
	};
}

async function findPanel(): Promise<HTMLElement> {
	return screen.findByRole('region', { name: i18n.t('uploads.heading') });
}

describe('uploads', () => {
	it('checks the same upload again when the check fails for a moment', async () => {
		installFakeStorage(STORAGE_ACCEPTED);

		const busy = errorResponse(503, 'server_busy');
		const api = mockDrive({ extraRoutes: { [`POST ${COMPLETE_PATH}`]: answersInTurn(busy, okResponse(UPLOADED)) } });

		renderRoute(ROUTES.home);
		await chooseFiles(pdfNamed('relatório.pdf'));

		const panel = await findPanel();

		await vi.waitFor(() => expect(within(panel).getByText(i18n.t('uploads.status.done'))).toBeDefined(), RETRY_TIMEOUT);
		expect(countRequests(api, 'POST', API_PATHS.uploads)).toBe(1);
		expect(countRequests(api, 'POST', COMPLETE_PATH)).toBe(2);
	});

	it('tries the check again, not the whole upload, when the person asks after it failed', async () => {
		installFakeStorage(STORAGE_ACCEPTED);

		const failure = errorResponse(500, 'internal_error');
		const api = mockDrive({
			extraRoutes: { [`POST ${COMPLETE_PATH}`]: answersInTurn(failure, failure, failure, okResponse(UPLOADED)) },
		});

		renderRoute(ROUTES.home);
		await chooseFiles(pdfNamed('relatório.pdf'));

		const panel = await findPanel();
		const retry = await within(panel).findByRole(
			'button',
			{ name: i18n.t('uploads.retryLabel', { name: 'relatório.pdf' }) },
			RETRY_TIMEOUT,
		);

		await userEvent.setup().click(retry);

		await vi.waitFor(() => expect(within(panel).getByText(i18n.t('uploads.status.done'))).toBeDefined());
		expect(countRequests(api, 'POST', API_PATHS.uploads)).toBe(1);
		expect(countRequests(api, 'POST', COMPLETE_PATH)).toBe(4);
	});

	it('gives back what a canceled upload held before showing it canceled', async () => {
		const storage = installHeldStorage(STORAGE_ACCEPTED);
		const api = mockDrive({ extraRoutes: { [`DELETE ${DISCARD_PATH}`]: () => ({ status: NO_CONTENT, body: null }) } });

		renderRoute(ROUTES.home);
		await chooseFiles(pdfNamed('relatório.pdf'));

		const user = userEvent.setup();
		const panel = await findPanel();

		await vi.waitFor(() => expect(storage.sent).toHaveLength(1));
		await user.click(
			within(panel).getByRole('button', { name: i18n.t('uploads.cancelLabel', { name: 'relatório.pdf' }) }),
		);

		await vi.waitFor(() => expect(countRequests(api, 'DELETE', DISCARD_PATH)).toBe(1));
		expect(within(panel).getByText(i18n.t('uploads.status.canceled'))).toBeDefined();
	});

	it('cancels while the content is checked, giving the upload back', async () => {
		installFakeStorage(STORAGE_ACCEPTED);

		const api = mockDrive({ extraRoutes: { [`DELETE ${DISCARD_PATH}`]: () => ({ status: NO_CONTENT, body: null }) } });

		holdRequestsTo(COMPLETE_PATH);
		renderRoute(ROUTES.home);
		await chooseFiles(pdfNamed('relatório.pdf'));

		const panel = await findPanel();

		await within(panel).findByText(i18n.t('uploads.status.checking'));
		await userEvent
			.setup()
			.click(within(panel).getByRole('button', { name: i18n.t('uploads.cancelLabel', { name: 'relatório.pdf' }) }));

		expect(await within(panel).findByText(i18n.t('uploads.status.canceled'))).toBeDefined();
		expect(countRequests(api, 'DELETE', DISCARD_PATH)).toBe(1);
	});

	it('shows as sent a file the check published before the cancel arrived', async () => {
		installFakeStorage(STORAGE_ACCEPTED);
		mockDrive({ extraRoutes: { [`DELETE ${DISCARD_PATH}`]: () => errorResponse(404, 'not_found') } });

		const release = holdRequestsTo(COMPLETE_PATH);

		renderRoute(ROUTES.home);
		await chooseFiles(pdfNamed('relatório.pdf'));

		const panel = await findPanel();

		await within(panel).findByText(i18n.t('uploads.status.checking'));
		release();
		await userEvent
			.setup()
			.click(within(panel).getByRole('button', { name: i18n.t('uploads.cancelLabel', { name: 'relatório.pdf' }) }));

		expect(await within(panel).findByText(i18n.t('uploads.status.done'))).toBeDefined();
	});

	it('asks again what to do when the file it replaces changed meanwhile', async () => {
		installFakeStorage(STORAGE_ACCEPTED);
		mockDrive({ extraRoutes: { [`POST ${COMPLETE_PATH}`]: () => errorResponse(409, 'version_conflict') } });
		renderRoute(ROUTES.home);
		await chooseFiles(pdfNamed('relatório.pdf'));

		const panel = await findPanel();

		expect(
			await within(panel).findByRole('button', { name: i18n.t('uploads.replaceLabel', { name: 'relatório.pdf' }) }),
		).toBeDefined();
	});

	it('says which types are accepted when it refuses one', async () => {
		installFakeStorage(STORAGE_ACCEPTED);
		mockDrive();
		renderRoute(ROUTES.home);
		await chooseFiles(new File(['<html></html>'], 'pagina.html', { type: 'text/html' }));

		const panel = await findPanel();

		expect(
			await within(panel).findByText(/^Este tipo de arquivo não é aceito\. Aceitos: PDF, PNG, .+ e JSON\.$/u),
		).toBeDefined();
	});

	it('gives back the upload a failed send started before starting another', async () => {
		installFakeStorage(STORAGE_REFUSED);

		const api = mockDrive({ extraRoutes: { [`DELETE ${DISCARD_PATH}`]: () => ({ status: NO_CONTENT, body: null }) } });

		renderRoute(ROUTES.home);
		await chooseFiles(pdfNamed('relatório.pdf'));

		const panel = await findPanel();
		const retry = await within(panel).findByRole('button', {
			name: i18n.t('uploads.retryLabel', { name: 'relatório.pdf' }),
		});

		await userEvent.setup().click(retry);

		await vi.waitFor(() => expect(countRequests(api, 'POST', API_PATHS.uploads)).toBe(2));
		expect(countRequests(api, 'DELETE', DISCARD_PATH)).toBe(1);
	});
});
