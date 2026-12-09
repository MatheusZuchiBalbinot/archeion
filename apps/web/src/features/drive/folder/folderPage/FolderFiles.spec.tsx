import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { strToU8, zipSync } from 'fflate';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import { API_PATHS, fillPath, MIME_TYPE, startUploadRequestSchema } from '@archeion/shared';

import { folderRoute, PREVIEW_PARAM, ROUTES, STORAGE_KEYS } from '@/constants/archeion';
import { ITEM_DRAG_TYPE } from '@/features/selection/dragContext';
import { navigateTo } from '@/lib/navigation';
import { chooseOption } from '@/test/chooseOption';
import { expectNoAxeViolations } from '@/test/expectNoAxeViolations';
import { installFakeStorage, installHeldStorage } from '@/test/fakeStorage';
import { loadPagesFirst } from '@/test/loadPagesFirst';
import {
	ANA,
	errorResponse,
	file,
	holdRequests,
	okResponse,
	rawResponse,
	ROOT_FOLDER_ID,
	type MockRoutes,
} from '@/test/mockApi';
import { CREATED_FOLDER_ID, findRequest, HOME, mockDrive, STORAGE_URL, UPLOAD_ID, WORK } from '@/test/mockDrive';
import { renderRoute } from '@/test/renderRoute';
import { pickRowAction } from '@/test/rowActions';

// Following a download link is browser navigation, which jsdom cannot do.
vi.mock('@/lib/navigation', () => ({ navigateTo: vi.fn(() => true) }));

const CONTRACT = file('01900000-0000-7000-8000-000000000020', ROOT_FOLDER_ID, 'contrato.pdf', 1536);
const STORAGE_ACCEPTED = 204;
const COMPLETE_PATH = fillPath(API_PATHS.uploadComplete, { uploadId: UPLOAD_ID });
const CONTRACT_DOWNLOAD_PATH = fillPath(API_PATHS.fileDownload, { fileId: CONTRACT.id });
const SIGNED_URL = 'http://storage.test/archeion-files/objects/abc?X-Amz-Signature=xyz';
// The Word reader loads on demand and parses the file: past waitFor's one second when the machine is busy.
const WORD_RENDER_TIMEOUT = { timeout: 5000 };

function pdfNamed(name: string): File {
	return new File(['%PDF-1.7 conteúdo'], name, { type: 'application/pdf' });
}

// The hidden input of New, under the name of its "Upload files" item: it sends to the folder open.
function fileInput(): HTMLInputElement {
	return screen.getByLabelText<HTMLInputElement>(i18n.t('uploads.choose'));
}

async function chooseFiles(...files: File[]): Promise<void> {
	const user = userEvent.setup();

	// Its button only opens the browser's file picker.
	await screen.findByRole('button', { name: i18n.t('newMenu.label') });
	await user.upload(fileInput(), files);
}

function liveAnnouncement(): string {
	const regions = screen.getAllByRole('status').filter((region) => region.classList.contains('visually-hidden'));

	return regions[0]?.textContent ?? '';
}

describe('files in a folder', () => {
	loadPagesFirst([ROUTES.folder]);

	it('lists a file after the folders, with its size, without a link', async () => {
		mockDrive({ files: [CONTRACT] });
		renderRoute(ROUTES.home);

		const fileName = await screen.findByText('contrato.pdf');
		const rows = screen.getAllByRole('row');

		expect(fileName.closest('a')).toBeNull();
		expect(screen.getByText('1,5 kB')).toBeDefined();
		expect(rows.at(-1)?.textContent).toContain('contrato.pdf');
	});

	it('uploads a chosen file straight to storage, then announces it and lists it', async () => {
		const storage = installFakeStorage(STORAGE_ACCEPTED);
		const api = mockDrive();
		const chosen = pdfNamed('relatório.pdf');

		renderRoute(ROUTES.home);
		await chooseFiles(chosen);

		await expectAnnouncement(i18n.t('uploads.announce.done', { name: 'relatório.pdf' }));

		const sentFields = storage.sent[0]?.fields ?? [];

		expect(findRequest(api, 'POST', API_PATHS.uploads)?.body).toEqual({
			parentId: ROOT_FOLDER_ID,
			name: 'relatório.pdf',
			sizeBytes: chosen.size,
			onConflict: 'fail',
		});
		expect(storage.sent[0]?.url).toBe(STORAGE_URL);
		expect(sentFields.map(([name]) => name)).toEqual(['key', 'policy', 'Content-Type', 'file']);
		expect(findRequest(api, 'POST', COMPLETE_PATH)).toBeDefined();
		// In the uploads dock and, a moment later (the list draws its new rows at a lower priority), in the list.
		await vi.waitFor(() => expect(screen.getAllByText('relatório.pdf')).toHaveLength(2));

		const row = screen.getByRole('row', { name: /relatório\.pdf/ });

		await vi.waitFor(() => expect(row.hasAttribute('data-spotlight')).toBe(true));
	});

	it('keeps uploading after the person leaves the folder, and says where the file went', async () => {
		const storage = installHeldStorage(STORAGE_ACCEPTED);
		const trashListing = { [`GET ${API_PATHS.trash}`]: () => okResponse({ items: [], nextCursor: null }) };
		const api = mockDrive({ extraRoutes: trashListing });
		const user = userEvent.setup();

		renderRoute(folderRoute(WORK.id));
		await chooseFiles(pdfNamed('relatório.pdf'));
		await vi.waitFor(() => expect(storage.sent).toHaveLength(1));
		await user.click(screen.getByRole('link', { name: i18n.t('nav.trash') }));
		await screen.findByRole('heading', { level: 1, name: i18n.t('trash.title') });
		expect(isLeavingThePageQuestioned()).toBe(true);
		storage.release();

		await expectAnnouncement(i18n.t('uploads.announce.done', { name: 'relatório.pdf' }));
		expect(findRequest(api, 'POST', COMPLETE_PATH)).toBeDefined();
		expect(isLeavingThePageQuestioned()).toBe(false);

		await user.click(screen.getByRole('link', { name: i18n.t('folders.rootName') }));

		const panel = await screen.findByRole('region', { name: i18n.t('uploads.heading') });

		expect(within(panel).getByText(i18n.t('uploads.destination', { folder: 'Trabalho' }))).toBeDefined();
	});

	it('uploads the files dropped onto the folder', async () => {
		installFakeStorage(STORAGE_ACCEPTED);
		mockDrive();
		renderRoute(ROUTES.home);

		const table = await screen.findByRole('table');
		const dataTransfer = { files: [pdfNamed('arrastado.pdf')], types: ['Files'] };

		fireEvent.dragEnter(table, { dataTransfer });
		fireEvent.dragOver(table, { dataTransfer });
		fireEvent.drop(table, { dataTransfer });

		await expectAnnouncement(i18n.t('uploads.announce.done', { name: 'arrastado.pdf' }));
	});

	it('uploads a file pasted on the page, naming a clipboard image by when it was pasted', async () => {
		installFakeStorage(STORAGE_ACCEPTED);

		const api = mockDrive();

		renderRoute(ROUTES.home);
		await screen.findByRole('table');

		const screenshot = new File([Uint8Array.from([0x89, 0x50, 0x4e, 0x47])], 'image.png', { type: 'image/png' });

		fireEvent.paste(document.body, { clipboardData: { files: [screenshot] } });

		await vi.waitFor(() => expect(findRequest(api, 'POST', API_PATHS.uploads)).toBeDefined());

		const { name } = startUploadRequestSchema.parse(findRequest(api, 'POST', API_PATHS.uploads)?.body);

		expect(name).toMatch(
			new RegExp(`^${i18n.t('uploads.pastedImage')} \\d{4}-\\d{2}-\\d{2} \\d{2}\\.\\d{2}\\.\\d{2}\\.png$`),
		);
	});

	it('leaves a paste into a field alone', async () => {
		const api = mockDrive();

		renderRoute(ROUTES.home);

		const search = await screen.findByRole('searchbox', { name: i18n.t('search.label') });

		fireEvent.paste(search, { clipboardData: { files: [pdfNamed('colado.pdf')] } });

		expect(findRequest(api, 'POST', API_PATHS.uploads)).toBeUndefined();
	});

	it('asks what to do when the name is taken, and sends the file again with the choice', async () => {
		installFakeStorage(STORAGE_ACCEPTED);

		const nameTaken: MockRoutes = { [`POST ${API_PATHS.uploads}`]: () => errorResponse(409, 'name_conflict') };
		const api = mockDrive({ extraRoutes: nameTaken });

		renderRoute(ROUTES.home);
		await chooseFiles(pdfNamed('relatório.pdf'));

		const user = userEvent.setup();
		const keepBoth = await screen.findByRole('button', {
			name: i18n.t('uploads.keepBothLabel', { name: 'relatório.pdf' }),
		});

		await expectAnnouncement(i18n.t('uploads.announce.conflict', { name: 'relatório.pdf' }));
		expect(
			screen.getByRole('button', { name: i18n.t('uploads.replaceLabel', { name: 'relatório.pdf' }) }),
		).toBeDefined();
		await user.click(keepBoth);

		await vi.waitFor(() =>
			expect(api.requests.filter((request) => request.path === API_PATHS.uploads).at(-1)?.body).toMatchObject({
				onConflict: 'keepBoth',
			}),
		);
	});

	it('resolves every name conflict with one choice', async () => {
		installFakeStorage(STORAGE_ACCEPTED);

		const nameTaken: MockRoutes = { [`POST ${API_PATHS.uploads}`]: () => errorResponse(409, 'name_conflict') };
		const api = mockDrive({ extraRoutes: nameTaken });

		renderRoute(ROUTES.home);
		await chooseFiles(pdfNamed('a.pdf'), pdfNamed('b.pdf'));

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('uploads.replaceAll', { count: 2 }) }));

		await vi.waitFor(() => {
			const replaced = api.requests.filter(
				(request) => request.path === API_PATHS.uploads && JSON.stringify(request.body).includes('"replace"'),
			);

			expect(replaced).toHaveLength(2);
		});
	});

	it('uploads a picked folder: creates it, then sends its files into it', async () => {
		installFakeStorage(STORAGE_ACCEPTED);

		const api = mockDrive();
		const photo = pdfNamed('relatório.pdf');

		// What the browser gives a file picked with its folder.
		Object.defineProperty(photo, 'webkitRelativePath', { value: 'Viagem/relatório.pdf' });
		renderRoute(ROUTES.home);
		await screen.findByRole('button', { name: i18n.t('newMenu.label') });

		const folderInput = document.querySelector<HTMLInputElement>('input[webkitdirectory]');

		if (folderInput === null) {
			throw new Error('New should have a folder picker');
		}

		await userEvent.setup().upload(folderInput, photo);

		await expectAnnouncement(i18n.t('uploads.announce.done', { name: 'relatório.pdf' }));
		expect(findRequest(api, 'POST', API_PATHS.folders)?.body).toEqual({ parentId: ROOT_FOLDER_ID, name: 'Viagem' });
		expect(findRequest(api, 'POST', API_PATHS.uploads)?.body).toMatchObject({
			parentId: CREATED_FOLDER_ID,
			name: 'relatório.pdf',
		});
	});

	it('sends three at a time; one still waiting can be canceled and tried again', async () => {
		const storage = installHeldStorage(STORAGE_ACCEPTED);

		mockDrive();
		renderRoute(ROUTES.home);
		await chooseFiles(pdfNamed('um.pdf'), pdfNamed('dois.pdf'), pdfNamed('tres.pdf'), pdfNamed('quatro.pdf'));

		const user = userEvent.setup();
		const panel = await screen.findByRole('region', { name: i18n.t('uploads.heading') });

		await vi.waitFor(() => expect(storage.sent).toHaveLength(3));
		await user.click(
			within(panel).getByRole('button', { name: i18n.t('uploads.cancelLabel', { name: 'quatro.pdf' }) }),
		);

		expect(within(panel).getByText(i18n.t('uploads.status.canceled'))).toBeDefined();
		await user.click(within(panel).getByRole('button', { name: i18n.t('uploads.retryLabel', { name: 'quatro.pdf' }) }));
		storage.release();

		await vi.waitFor(() => expect(storage.sent).toHaveLength(4));
	});

	it('refuses a file type before calling the API', async () => {
		installFakeStorage(STORAGE_ACCEPTED);

		const api = mockDrive();

		renderRoute(ROUTES.home);
		await chooseFiles(new File(['<html></html>'], 'pagina.html', { type: 'text/html' }));

		expect(await screen.findByText(/^Este tipo de arquivo não é aceito\./u)).toBeDefined();
		expect(findRequest(api, 'POST', API_PATHS.uploads)).toBeUndefined();
	});

	it('says when the content does not match the extension', async () => {
		installFakeStorage(STORAGE_ACCEPTED);
		mockDrive({ extraRoutes: { [`POST ${COMPLETE_PATH}`]: () => errorResponse(422, 'file_content_rejected') } });
		renderRoute(ROUTES.home);
		await chooseFiles(pdfNamed('programa.pdf'));

		const reason = i18n.t('uploads.failures.contentRejected');

		expect(await screen.findByText(reason)).toBeDefined();
		await expectAnnouncement(i18n.t('uploads.announce.failed', { name: 'programa.pdf', reason }));
	});

	it('says how much space there is when the file does not fit', async () => {
		installFakeStorage(STORAGE_ACCEPTED);
		mockDrive({ extraRoutes: { [`POST ${API_PATHS.uploads}`]: () => errorResponse(409, 'quota_exceeded') } });
		renderRoute(ROUTES.home);
		await chooseFiles(pdfNamed('grande.pdf'));

		expect(await screen.findByText('Não cabe no seu espaço de 1 GB.')).toBeDefined();
	});

	it('says the service takes no new files when it holds all it may', async () => {
		installFakeStorage(STORAGE_ACCEPTED);
		mockDrive({ extraRoutes: { [`POST ${API_PATHS.uploads}`]: () => errorResponse(503, 'storage_budget_spent') } });
		renderRoute(ROUTES.home);
		await chooseFiles(pdfNamed('grande.pdf'));

		expect(await screen.findByText(i18n.t('uploads.failures.serviceFull'))).toBeDefined();
	});

	it('clears the finished uploads from the panel', async () => {
		installFakeStorage(STORAGE_ACCEPTED);
		mockDrive();
		renderRoute(ROUTES.home);
		await chooseFiles(new File(['x'], 'pagina.html'));

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('uploads.close') }));

		expect(screen.queryByRole('region', { name: i18n.t('uploads.heading') })).toBeNull();
	});

	it('offers renaming and sharing in the bar when one item is selected, and opens a file from its details', async () => {
		mockDrive({ files: [CONTRACT] });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('checkbox', { name: i18n.t('bulk.select', { name: 'contrato.pdf' }) }));

		const bar = screen.getByRole('region', { name: i18n.t('bulk.label') });

		expect(within(bar).getByRole('button', { name: i18n.t('folders.rename') })).toBeDefined();
		await user.click(within(bar).getByRole('button', { name: i18n.t('shares.share') }));
		expect(screen.getByRole('dialog', { name: i18n.t('shares.dialog.title', { name: 'contrato.pdf' }) })).toBeDefined();
	});

	it('stars a file from its row, which the API is asked to keep', async () => {
		const starPath = fillPath(API_PATHS.nodeStar, { nodeId: CONTRACT.id });
		const api = mockDrive({
			files: [CONTRACT],
			extraRoutes: { [`PUT ${starPath}`]: () => okResponse({ ...CONTRACT, isStarred: true }) },
		});

		renderRoute(ROUTES.home);

		const user = userEvent.setup();
		const star = await screen.findByRole('button', { name: i18n.t('favorites.toggle', { name: 'contrato.pdf' }) });

		expect(star.getAttribute('aria-pressed')).toBe('false');
		await user.click(star);

		expect(findRequest(api, 'PUT', starPath)).toBeDefined();
	});

	it('shows the star at once, before the API answers, and takes it back when the API refuses it', async () => {
		const starPath = fillPath(API_PATHS.nodeStar, { nodeId: CONTRACT.id });
		const starLabel = i18n.t('favorites.toggle', { name: 'contrato.pdf' });

		mockDrive({ files: [CONTRACT], extraRoutes: { [`PUT ${starPath}`]: () => errorResponse(404, 'not_found') } });

		const releaseStar = holdRequests('PUT');

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: starLabel }));
		await vi.waitFor(() =>
			expect(screen.getByRole('button', { name: starLabel }).getAttribute('aria-pressed')).toBe('true'),
		);
		releaseStar();

		expect(await screen.findByText(i18n.t('apiErrors.not_found'))).toBeDefined();
		await vi.waitFor(() =>
			expect(screen.getByRole('button', { name: starLabel }).getAttribute('aria-pressed')).toBe('false'),
		);
	});

	it('shows a file’s details beside the list, and gives focus back to its menu on Escape', async () => {
		const activity = {
			items: [{ kind: 'renamed', at: '2026-10-28T12:00:00.000Z', name: 'contrato.pdf', folder: null, rewoundTo: null }],
		};
		const activityRoute: MockRoutes = {
			[`GET ${fillPath(API_PATHS.nodeActivity, { nodeId: CONTRACT.id })}`]: () => okResponse(activity),
		};

		mockDrive({ files: [CONTRACT], extraRoutes: activityRoute });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'contrato.pdf', i18n.t('details.title'));

		const panel = screen.getByRole('region', { name: i18n.t('details.title') });

		expect(within(panel).getByRole('heading', { level: 3, name: 'contrato.pdf' })).toBeDefined();
		expect(within(panel).getByText(`${i18n.t('details.kinds.document')} · PDF`)).toBeDefined();
		expect(within(panel).getByText('1,5 kB')).toBeDefined();
		expect(await within(panel).findByText(i18n.t('details.events.renamed', { name: 'contrato.pdf' }))).toBeDefined();
		expect(document.activeElement).toBe(within(panel).getByRole('heading', { level: 2 }));
		expect(within(panel).getByRole('button', { name: i18n.t('shares.share') })).toBeDefined();
		expect(within(panel).getByRole('link', { name: i18n.t('folders.rootName') })).toBeDefined();

		await user.keyboard('{Escape}');

		expect(screen.queryByRole('region', { name: i18n.t('details.title') })).toBeNull();
		expect(document.activeElement).toBe(
			screen.getByRole('button', { name: i18n.t('folders.actionsLabel', { name: 'contrato.pdf' }) }),
		);
	});

	it('keeps notes on a file in its details: adds one, and deletes one after asking', async () => {
		const notesPath = fillPath(API_PATHS.nodeNotes, { nodeId: CONTRACT.id });
		const notePath = fillPath(API_PATHS.note, { noteId: '01900000-0000-7000-8000-0000000000b9' });
		let notes = [
			{
				id: '01900000-0000-7000-8000-0000000000b9',
				text: 'Assinado em outubro.',
				createdAt: '2026-10-28T12:00:00.000Z',
			},
		];
		const notesRoutes: MockRoutes = {
			[`GET ${notesPath}`]: () => okResponse({ items: notes }),
			[`POST ${notesPath}`]: () => {
				notes = [
					{
						id: '01900000-0000-7000-8000-0000000000ba',
						text: 'Renovar em 2027.',
						createdAt: '2026-10-29T12:00:00.000Z',
					},
					...notes,
				];

				return { status: 201, body: notes[0] };
			},
			[`DELETE ${notePath}`]: () => {
				notes = notes.filter((note) => note.id !== '01900000-0000-7000-8000-0000000000b9');

				return { status: 204, body: null };
			},
		};
		const api = mockDrive({ files: [CONTRACT], extraRoutes: notesRoutes });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'contrato.pdf', i18n.t('details.title'));

		const panel = screen.getByRole('region', { name: i18n.t('details.title') });

		expect(await within(panel).findByText('Assinado em outubro.')).toBeDefined();

		await user.type(within(panel).getByRole('textbox', { name: i18n.t('details.notes.label') }), 'Renovar em 2027.');
		await user.click(within(panel).getByRole('button', { name: i18n.t('details.notes.add') }));

		expect(await within(panel).findByText('Renovar em 2027.')).toBeDefined();
		expect(findRequest(api, 'POST', notesPath)?.body).toEqual({ text: 'Renovar em 2027.' });

		const [, older] = within(panel).getAllByRole('button', { name: i18n.t('details.notes.delete') });

		if (older === undefined) {
			throw new Error('No second note');
		}

		await user.click(older);
		await user.click(
			within(screen.getByRole('dialog', { name: i18n.t('details.notes.deleteTitle') })).getByRole('button', {
				name: i18n.t('details.notes.deleteConfirm'),
			}),
		);

		await vi.waitFor(() => expect(within(panel).queryByText('Assinado em outubro.')).toBeNull());
	});

	it('lists the earlier versions of a file, restores one and deletes another after asking', async () => {
		const older = {
			id: '01900000-0000-7000-8000-0000000000a1',
			sizeBytes: 900,
			contentType: 'application/pdf',
			createdAt: '2026-10-01T12:00:00.000Z',
		};
		const oldest = {
			id: '01900000-0000-7000-8000-0000000000a2',
			sizeBytes: 700,
			contentType: 'application/pdf',
			createdAt: '2026-09-01T12:00:00.000Z',
		};
		const restorePath = fillPath(API_PATHS.fileVersionRestore, { fileId: CONTRACT.id, versionId: older.id });
		const deletePath = fillPath(API_PATHS.fileVersion, { fileId: CONTRACT.id, versionId: oldest.id });
		const versionRoutes: MockRoutes = {
			[`GET ${fillPath(API_PATHS.fileVersions, { fileId: CONTRACT.id })}`]: () =>
				okResponse({ items: [older, oldest] }),
			[`POST ${restorePath}`]: () => okResponse({ ...CONTRACT, sizeBytes: 900 }),
			[`DELETE ${deletePath}`]: () => new Response(null, { status: 204 }),
		};
		const api = mockDrive({ files: [CONTRACT], extraRoutes: versionRoutes });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'contrato.pdf', i18n.t('details.title'));

		const versions = await screen.findByRole('region', { name: i18n.t('details.versions.title') });
		const [olderDate, oldestDate] = within(versions)
			.getAllByRole('time')
			.map((time) => time.textContent ?? '');

		await user.click(
			within(versions).getByRole('button', { name: i18n.t('details.versions.restore', { date: olderDate }) }),
		);

		expect(
			await screen.findByText(i18n.t('details.versions.restored', { date: olderDate, name: 'contrato.pdf' })),
		).toBeDefined();
		expect(findRequest(api, 'POST', restorePath)).toBeDefined();

		await user.click(
			within(versions).getByRole('button', { name: i18n.t('details.versions.delete', { date: oldestDate }) }),
		);

		const confirm = screen.getByRole('dialog', { name: i18n.t('details.versions.confirmTitle') });

		await user.click(within(confirm).getByRole('button', { name: i18n.t('details.versions.confirm') }));

		expect(await screen.findByText(i18n.t('details.versions.deleted'))).toBeDefined();
		expect(findRequest(api, 'DELETE', deletePath)).toBeDefined();
	});

	it('makes a link for someone to send files into a folder, shown once', async () => {
		const linkPath = fillPath(API_PATHS.folderUploadLinks, { folderId: WORK.id });
		const created = {
			link: {
				id: '01900000-0000-7000-8000-0000000000b1',
				folderId: WORK.id,
				createdAt: '2026-10-31T12:00:00.000Z',
				expiresAt: '2026-11-07T12:00:00.000Z',
				hasPassword: false,
				maxFiles: 500,
				filesReceived: 0,
			},
			token: 'b'.repeat(43),
		};
		const routes: MockRoutes = {
			[`GET ${linkPath}`]: () => okResponse({ items: [] }),
			[`POST ${linkPath}`]: () => okResponse(created),
		};
		const api = mockDrive({ extraRoutes: routes });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'Trabalho', i18n.t('uploadLinks.action'));

		const dialog = screen.getByRole('dialog', { name: i18n.t('uploadLinks.dialog.title', { name: 'Trabalho' }) });

		await user.click(within(dialog).getByRole('button', { name: i18n.t('shares.dialog.create') }));

		expect(
			(await within(dialog).findByRole('textbox', { name: i18n.t('shares.dialog.newLinkLabel') })).getAttribute(
				'value',
			),
		).toContain(`/u/${created.token}`);
		expect(findRequest(api, 'POST', linkPath)?.body).toMatchObject({ maxFiles: null, password: null });
		expect(within(dialog).getByRole('img', { name: i18n.t('shares.qr.label') })).toBeDefined();
		expect(within(dialog).getByRole('button', { name: i18n.t('shares.qr.save') })).toBeDefined();
		// Copied as it appears: closing the dialog first does not lose the link.
		expect(await within(dialog).findByText(i18n.t('shares.dialog.copiedOnCreate'))).toBeDefined();
		expect(await navigator.clipboard.readText()).toContain(`/u/${created.token}`);
	});

	it('makes a link for anyone to look through a folder and download from it, shown once', async () => {
		const linkPath = fillPath(API_PATHS.folderFolderLinks, { folderId: WORK.id });
		const created = {
			link: {
				id: '01900000-0000-7000-8000-0000000000b2',
				folderId: WORK.id,
				createdAt: '2026-10-31T12:00:00.000Z',
				expiresAt: '2026-11-07T12:00:00.000Z',
				hasPassword: false,
				accessCount: 0,
				lastAccessedAt: null,
			},
			token: 'c'.repeat(43),
		};
		const routes: MockRoutes = {
			[`GET ${linkPath}`]: () => okResponse({ items: [] }),
			[`POST ${linkPath}`]: () => okResponse(created),
		};
		const api = mockDrive({ extraRoutes: routes });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'Trabalho', i18n.t('folderLinks.share'));

		const dialog = screen.getByRole('dialog', { name: i18n.t('folderLinks.dialog.title', { name: 'Trabalho' }) });

		await user.click(within(dialog).getByRole('button', { name: i18n.t('shares.dialog.create') }));

		expect(
			(await within(dialog).findByRole('textbox', { name: i18n.t('shares.dialog.newLinkLabel') })).getAttribute(
				'value',
			),
		).toContain(`/f/${created.token}`);
		expect(findRequest(api, 'POST', linkPath)?.body).toMatchObject({ password: null });
	});

	it('revokes a folder link after asking, naming the folder in the question', async () => {
		const linkPath = fillPath(API_PATHS.folderFolderLinks, { folderId: WORK.id });
		const linkId = '01900000-0000-7000-8000-0000000000b3';
		const revokePath = fillPath(API_PATHS.folderLinkRevoke, { linkId });
		const active = {
			id: linkId,
			folderId: WORK.id,
			createdAt: '2026-10-31T12:00:00.000Z',
			expiresAt: '2026-11-07T12:00:00.000Z',
			hasPassword: true,
			accessCount: 3,
			lastAccessedAt: null,
		};
		const routes: MockRoutes = {
			[`GET ${linkPath}`]: () => okResponse({ items: [active] }),
			[`POST ${revokePath}`]: () => ({ status: 204, body: null }),
		};
		const api = mockDrive({ extraRoutes: routes });
		const revokePrefix = i18n.t('shares.dialog.revokeLabel', { date: '' });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'Trabalho', i18n.t('folderLinks.share'));

		const dialog = screen.getByRole('dialog', { name: i18n.t('folderLinks.dialog.title', { name: 'Trabalho' }) });

		expect(await within(dialog).findByText(i18n.t('folderLinks.dialog.opened', { count: 3 }))).toBeDefined();
		await user.click(within(dialog).getByRole('button', { name: (name) => name.startsWith(revokePrefix) }));

		const confirm = screen.getByRole('dialog', { name: i18n.t('shares.revokeConfirm.title') });

		expect(confirm.textContent).toContain('Trabalho');
		await user.click(within(confirm).getByRole('button', { name: i18n.t('shares.revokeConfirm.confirm') }));

		expect(await screen.findByText(i18n.t('shares.toasts.revoked'))).toBeDefined();
		expect(findRequest(api, 'POST', revokePath)).toBeDefined();
	});

	it('compares an earlier version of a text file with the current one, line by line', async () => {
		const notes = file('01900000-0000-7000-8000-000000000047', ROOT_FOLDER_ID, 'lista.txt', 16);
		const version = {
			id: '01900000-0000-7000-8000-0000000000a9',
			sizeBytes: 9,
			contentType: 'text/plain; charset=utf-8',
			createdAt: '2026-10-01T12:00:00.000Z',
		};
		const versionUrl = 'http://storage.test/archeion-files/objects/old?X-Amz-Signature=old';
		const routes: MockRoutes = {
			[`GET ${fillPath(API_PATHS.fileVersions, { fileId: notes.id })}`]: () => okResponse({ items: [version] }),
			[`GET ${fillPath(API_PATHS.fileVersionDownload, { fileId: notes.id, versionId: version.id })}`]: () =>
				okResponse({ url: versionUrl, expiresAt: '2026-10-28T12:05:00.000Z' }),
			[`GET ${fillPath(API_PATHS.fileDownload, { fileId: notes.id })}`]: () =>
				okResponse({ url: SIGNED_URL, expiresAt: '2026-10-28T12:05:00.000Z' }),
			[`GET ${new URL(versionUrl).pathname}`]: () => rawResponse('pão\nleite'),
			[`GET ${new URL(SIGNED_URL).pathname}`]: () => rawResponse('pão\nleite\ncafé'),
		};

		mockDrive({ files: [notes], extraRoutes: routes });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'lista.txt', i18n.t('details.title'));

		const versions = await screen.findByRole('region', { name: i18n.t('details.versions.title') });
		const compare = await within(versions).findByRole('button', { name: /^Comparar a versão de/ });

		await user.click(compare);

		const dialog = screen.getByRole('dialog', { name: i18n.t('diff.title', { name: 'lista.txt' }) });

		expect(await within(dialog).findByText(i18n.t('diff.addedCount', { count: 1 }))).toBeDefined();
		expect(within(dialog).getByRole('row', { name: /café/ }).getAttribute('data-change')).toBe('added');
	});

	it('compares a Word version with the current one by the text the indexer read of each', async () => {
		const letter = file('01900000-0000-7000-8000-000000000048', ROOT_FOLDER_ID, 'carta.docx', 4096);
		const version = {
			id: '01900000-0000-7000-8000-0000000000aa',
			sizeBytes: 4000,
			contentType: MIME_TYPE.docx,
			createdAt: '2026-10-01T12:00:00.000Z',
		};
		const texts = { earlier: 'Prazo de 30 dias.\nAssinado.', current: 'Prazo de 45 dias.\nAssinado.' };
		const routes: MockRoutes = {
			[`GET ${fillPath(API_PATHS.fileVersions, { fileId: letter.id })}`]: () => okResponse({ items: [version] }),
			[`GET ${fillPath(API_PATHS.fileVersionTexts, { fileId: letter.id, versionId: version.id })}`]: () =>
				okResponse(texts),
		};

		mockDrive({ files: [letter], extraRoutes: routes });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'carta.docx', i18n.t('details.title'));

		const versions = await screen.findByRole('region', { name: i18n.t('details.versions.title') });

		await user.click(await within(versions).findByRole('button', { name: /^Comparar a versão de/ }));

		const dialog = screen.getByRole('dialog', { name: i18n.t('diff.title', { name: 'carta.docx' }) });

		expect(await within(dialog).findByText(i18n.t('diff.addedCount', { count: 1 }))).toBeDefined();
		expect(
			within(dialog)
				.getByRole('row', { name: /45 dias/ })
				.getAttribute('data-change'),
		).toBe('added');
		expect(
			within(dialog)
				.getByRole('row', { name: /30 dias/ })
				.getAttribute('data-change'),
		).toBe('removed');
	});

	it('says so when a PDF version was replaced before its text was read, instead of failing', async () => {
		const report = file('01900000-0000-7000-8000-000000000049', ROOT_FOLDER_ID, 'relatorio.pdf', 4096);
		const version = {
			id: '01900000-0000-7000-8000-0000000000ab',
			sizeBytes: 4000,
			contentType: MIME_TYPE.pdf,
			createdAt: '2026-10-01T12:00:00.000Z',
		};
		const routes: MockRoutes = {
			[`GET ${fillPath(API_PATHS.fileVersions, { fileId: report.id })}`]: () => okResponse({ items: [version] }),
			[`GET ${fillPath(API_PATHS.fileVersionTexts, { fileId: report.id, versionId: version.id })}`]: () =>
				okResponse({ earlier: null, current: 'Receita de outubro.' }),
		};

		mockDrive({ files: [report], extraRoutes: routes });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'relatorio.pdf', i18n.t('details.title'));

		const versions = await screen.findByRole('region', { name: i18n.t('details.versions.title') });

		await user.click(await within(versions).findByRole('button', { name: /^Comparar a versão de/ }));

		const dialog = screen.getByRole('dialog', { name: i18n.t('diff.title', { name: 'relatorio.pdf' }) });

		expect(await within(dialog).findByText(i18n.t('diff.earlierUnread'))).toBeDefined();
	});

	it('describes the folder on screen when nothing is selected', async () => {
		mockDrive();
		renderRoute(folderRoute(WORK.id));

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('details.toggle') }));

		const panel = screen.getByRole('region', { name: i18n.t('details.title') });

		expect(within(panel).getByRole('heading', { level: 3, name: 'Trabalho' })).toBeDefined();
		expect(within(panel).getByRole('link', { name: i18n.t('folders.rootName') })).toBeDefined();
	});

	it('keeps the panel open on the next folder, and tells what each folder holds', async () => {
		const workDetails = { kind: 'folder', childCount: 3, folderCount: 1, fileCount: 4, totalBytes: 2_500_000 };
		const homeDetails = { kind: 'folder', childCount: 1, folderCount: 0, fileCount: 1, totalBytes: 1000 };

		mockDrive({
			extraRoutes: {
				[`GET ${fillPath(API_PATHS.nodeDetails, { nodeId: WORK.id })}`]: () => okResponse(workDetails),
				[`GET ${fillPath(API_PATHS.nodeDetails, { nodeId: HOME.id })}`]: () => okResponse(homeDetails),
			},
		});
		renderRoute(folderRoute(WORK.id));

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('details.toggle') }));

		const panel = screen.getByRole('region', { name: i18n.t('details.title') });
		const contents = i18n.t('details.facts.foldersAndFiles', {
			folders: i18n.t('details.facts.folders', { count: 1 }),
			files: i18n.t('details.facts.files', { count: 4 }),
		});

		expect(await within(panel).findByText(contents)).toBeDefined();
		expect(within(panel).getByText(i18n.t('details.facts.items', { count: 3 }))).toBeDefined();
		expect(localStorage.getItem(STORAGE_KEYS.detailsOpen)).toBe('true');
		await user.click(
			within(screen.getByRole('navigation', { name: i18n.t('folders.breadcrumbLabel') })).getByRole('link', {
				name: i18n.t('folders.rootName'),
			}),
		);
		await user.click(await screen.findByRole('link', { name: 'Casa' }));

		const nextPanel = await screen.findByRole('region', { name: i18n.t('details.title') });

		expect(await within(nextPanel).findByText(i18n.t('details.facts.items', { count: 1 }))).toBeDefined();
		expect(screen.getByRole('button', { name: i18n.t('details.toggle') }).getAttribute('aria-pressed')).toBe('true');
	});

	it('tells what was read from a file: its pages, words and first lines', async () => {
		const contractDetails = {
			kind: 'file',
			contentType: 'application/pdf',
			versionCount: 0,
			activeLinkCount: 0,
			content: {
				status: 'ready',
				excerpt: 'Contrato de locação entre as partes.',
				wordCount: 312,
				pageCount: 2,
				slideCount: null,
				takenAt: null,
			},
		};

		mockDrive({
			files: [CONTRACT],
			extraRoutes: {
				[`GET ${fillPath(API_PATHS.nodeDetails, { nodeId: CONTRACT.id })}`]: () => okResponse(contractDetails),
			},
		});
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'contrato.pdf', i18n.t('details.title'));

		const panel = screen.getByRole('region', { name: i18n.t('details.title') });
		const reading = `${i18n.t('details.facts.pages', { count: 2 })} · ${i18n.t('details.facts.words', { count: 312 })}`;

		expect(await within(panel).findByText(reading)).toBeDefined();
		expect(within(panel).getByText('application/pdf')).toBeDefined();
		expect(within(panel).getByText('Contrato de locação entre as partes.')).toBeDefined();
	});

	it('opens a file’s earlier versions straight from its menu', async () => {
		const older = {
			id: '01900000-0000-7000-8000-0000000000a1',
			sizeBytes: 900,
			contentType: 'application/pdf',
			createdAt: '2026-10-01T12:00:00.000Z',
		};
		const versionRoutes: MockRoutes = {
			[`GET ${fillPath(API_PATHS.fileVersions, { fileId: CONTRACT.id })}`]: () => okResponse({ items: [older] }),
		};

		mockDrive({ files: [CONTRACT], extraRoutes: versionRoutes });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'contrato.pdf', i18n.t('folders.versions'));

		const dialog = await screen.findByRole('dialog', { name: 'contrato.pdf' });
		const versions = await within(dialog).findByRole('region', { name: i18n.t('details.versions.title') });

		expect(await within(versions).findAllByRole('time')).toHaveLength(1);
	});

	it('moves a file dragged onto a folder row, the keyboard having the Move action for the same', async () => {
		const api = mockDrive({ files: [CONTRACT] });

		renderRoute(ROUTES.home);

		const fileRow = await screen.findByRole('row', { name: /contrato\.pdf/ });
		const folderRow = screen.getByRole('row', { name: /Trabalho/ });
		const dataTransfer = {
			setData: vi.fn(),
			setDragImage: vi.fn(),
			types: [ITEM_DRAG_TYPE],
			effectAllowed: 'none',
			dropEffect: 'none',
		};

		const subject = i18n.t('drag.named', { name: 'contrato.pdf' });

		fireEvent.dragStart(fileRow, { dataTransfer });

		// Dragging says what a drop does: it moves into a folder, never to another place in the list.
		expect(screen.getByText(i18n.t('drag.status.hint', { subject }))).toBeDefined();
		fireEvent.dragOver(folderRow, { dataTransfer });
		expect(folderRow.hasAttribute('data-drop-over')).toBe(true);
		expect(screen.getByText(i18n.t('drag.status.into', { subject, folder: 'Trabalho' }))).toBeDefined();
		fireEvent.drop(folderRow, { dataTransfer });

		expect(await screen.findByText(i18n.t('bulk.toasts.moved', { count: 1 }))).toBeDefined();
		expect(screen.queryByText(i18n.t('drag.status.into', { subject, folder: 'Trabalho' }))).toBeNull();
		expect(findRequest(api, 'POST', API_PATHS.nodesMove)?.body).toEqual({ nodeIds: [CONTRACT.id], parentId: WORK.id });
	});

	it('acts on the file from the preview: Delete sends it to the trash and shows the next one', async () => {
		const beach = file('01900000-0000-7000-8000-000000000049', ROOT_FOLDER_ID, 'praia.png', 2048);
		const mountain = file('01900000-0000-7000-8000-00000000004a', ROOT_FOLDER_ID, 'serra.png', 2048);
		const trashed: MockRoutes = {
			[`POST ${fillPath(API_PATHS.nodeTrash, { nodeId: beach.id })}`]: () =>
				okResponse({ batchId: '01900000-0000-7000-8000-0000000000ac', revokedLinkCount: 0 }),
		};
		const api = mockDrive({ files: [beach, mountain], extraRoutes: trashed });
		const { router } = renderRoute(ROUTES.home);
		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('viewer.openLabel', { name: 'praia.png' }) }));

		const dialog = await screen.findByRole('dialog', { name: 'praia.png' });

		expect(
			within(dialog).getByRole('button', { name: i18n.t('favorites.toggle', { name: 'praia.png' }) }),
		).toBeDefined();
		// The modal takes the focus in a browser; jsdom's stand-in for it does not.
		within(dialog)
			.getByRole('button', { name: i18n.t('shares.share') })
			.focus();
		await user.keyboard('{Delete}');

		expect(await screen.findByRole('dialog', { name: 'serra.png' })).toBeDefined();
		expect(router.state.location.search).toBe(`?${PREVIEW_PARAM}=${mountain.id}`);
		expect(
			api.requests.filter((request) => request.path === fillPath(API_PATHS.nodeTrash, { nodeId: beach.id })),
		).toHaveLength(1);
	});

	it('plays a video in the preview from its signed link, never autoplaying', async () => {
		const trip = file('01900000-0000-7000-8000-00000000004b', ROOT_FOLDER_ID, 'viagem.mp4', 4096);
		const routes = {
			[`GET ${fillPath(API_PATHS.fileDownload, { fileId: trip.id })}`]: () =>
				okResponse({ url: SIGNED_URL, expiresAt: '2026-10-28T12:05:00.000Z' }),
		};

		mockDrive({ files: [trip], extraRoutes: routes });
		renderRoute(ROUTES.home);

		await userEvent
			.setup()
			.click(await screen.findByRole('button', { name: i18n.t('viewer.openLabel', { name: 'viagem.mp4' }) }));

		const video = await screen.findByLabelText<HTMLVideoElement>(i18n.t('preview.videoLabel', { name: 'viagem.mp4' }));

		expect(video.getAttribute('src')).toBe(SIGNED_URL);
		expect(video.controls).toBe(true);
		expect(video.autoplay).toBe(false);
	});

	it('keeps the open preview in the address: Back closes it, and the address opens it again', async () => {
		const beach = file('01900000-0000-7000-8000-000000000048', ROOT_FOLDER_ID, 'praia.png', 2048);

		mockDrive({ files: [beach] });

		const { router, unmount } = renderRoute(ROUTES.home);
		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('viewer.openLabel', { name: 'praia.png' }) }));

		expect(await screen.findByRole('dialog', { name: 'praia.png' })).toBeDefined();
		expect(router.state.location.search).toBe(`?${PREVIEW_PARAM}=${beach.id}`);

		await act(() => router.navigate(-1));

		expect(screen.queryByRole('dialog', { name: 'praia.png' })).toBeNull();
		expect(screen.getByRole('heading', { level: 1, name: i18n.t('folders.rootName') })).toBeDefined();

		unmount();
		renderRoute(`${ROUTES.home}?${PREVIEW_PARAM}=${beach.id}`);

		expect(await screen.findByRole('dialog', { name: 'praia.png' })).toBeDefined();
	});

	// A double click sends both clicks before the page draws the preview the first one opened.
	it('opens a double-clicked file once: one Back closes the preview', async () => {
		const beach = file('01900000-0000-7000-8000-000000000049', ROOT_FOLDER_ID, 'praia.png', 2048);

		mockDrive({ files: [beach] });

		const { router } = renderRoute(ROUTES.home);
		const openButton = await screen.findByRole('button', { name: i18n.t('viewer.openLabel', { name: 'praia.png' }) });

		act(() => {
			fireEvent.click(openButton);
			fireEvent.click(openButton);
		});

		expect(await screen.findByRole('dialog', { name: 'praia.png' })).toBeDefined();

		await act(() => router.navigate(-1));

		expect(screen.queryByRole('dialog', { name: 'praia.png' })).toBeNull();
		expect(router.state.location.search).toBe('');
	});

	it('opens a file in the preview, which walks the folder’s files with the arrow keys', async () => {
		const beach = file('01900000-0000-7000-8000-000000000041', ROOT_FOLDER_ID, 'praia.png', 2048);
		const mountain = file('01900000-0000-7000-8000-000000000042', ROOT_FOLDER_ID, 'serra.png', 2048);

		const api = mockDrive({ files: [CONTRACT, beach, mountain] });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('viewer.openLabel', { name: 'praia.png' }) }));

		const preview = screen.getByRole('dialog', { name: 'praia.png' });

		// It opens on the file's name, not on a button an Enter or a Space would press.
		await vi.waitFor(() =>
			expect(document.activeElement).toBe(within(preview).getByRole('heading', { level: 2, name: 'praia.png' })),
		);
		// The API cannot see the bytes leave storage: the page writes the view into the file's history.
		await vi.waitFor(() =>
			expect(findRequest(api, 'POST', fillPath(API_PATHS.fileAccess, { fileId: beach.id }))?.body).toEqual({
				kind: 'viewed',
			}),
		);
		expect(screen.getByText(i18n.t('viewer.filePosition', { current: 2, total: 3 }))).toBeDefined();
		await user.keyboard('{ArrowRight}');
		expect(screen.getByRole('dialog', { name: 'serra.png' })).toBeDefined();
		expect(screen.getByRole('button', { name: i18n.t('viewer.next') }).hasAttribute('disabled')).toBe(true);

		await user.click(screen.getByRole('button', { name: i18n.t('viewer.close') }));

		// The list points out the file seen last, not the one opened.
		const mountainRow = screen.getByRole('row', { name: /serra\.png/ });
		const beachRow = screen.getByRole('row', { name: /praia\.png/ });

		await vi.waitFor(() => expect(mountainRow.hasAttribute('data-spotlight')).toBe(true));
		expect(beachRow.hasAttribute('data-spotlight')).toBe(false);
	});

	it('zooms a photo with buttons too, for one finger and the keyboard, which only zoom in at the fit', async () => {
		const beach = file('01900000-0000-7000-8000-000000000041', ROOT_FOLDER_ID, 'praia.png', 2048);
		const routes = {
			[`GET ${fillPath(API_PATHS.fileDownload, { fileId: beach.id })}`]: () =>
				okResponse({ url: SIGNED_URL, expiresAt: '2026-10-28T12:05:00.000Z' }),
		};

		mockDrive({ files: [beach], extraRoutes: routes });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('viewer.openLabel', { name: 'praia.png' }) }));

		const dialog = await screen.findByRole('dialog', { name: 'praia.png' });

		expect(await within(dialog).findByRole('img', { name: 'praia.png' })).toBeDefined();
		expect(
			within(dialog)
				.getByRole('button', { name: i18n.t('preview.zoomIn') })
				.hasAttribute('disabled'),
		).toBe(false);
		expect(
			within(dialog)
				.getByRole('button', { name: i18n.t('preview.zoomOut') })
				.hasAttribute('disabled'),
		).toBe(true);
		expect(
			within(dialog)
				.getByRole('button', { name: i18n.t('preview.zoomReset') })
				.hasAttribute('disabled'),
		).toBe(true);
	});

	it('shows a Markdown file as a page, read from storage through its signed link', async () => {
		const notes = file('01900000-0000-7000-8000-000000000043', ROOT_FOLDER_ID, 'roteiro.md', 64);
		const routes = {
			[`GET ${fillPath(API_PATHS.fileDownload, { fileId: notes.id })}`]: () =>
				okResponse({ url: SIGNED_URL, expiresAt: '2026-10-28T12:05:00.000Z' }),
			[`GET ${new URL(SIGNED_URL).pathname}`]: () =>
				rawResponse('# Lisboa\n\n- **Belém** de manhã\n- [mapa](https://exemplo.com)'),
		};

		mockDrive({ files: [notes], extraRoutes: routes });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('viewer.openLabel', { name: 'roteiro.md' }) }));

		const dialog = screen.getByRole('dialog', { name: 'roteiro.md' });

		expect(await within(dialog).findByRole('heading', { level: 3, name: 'Lisboa' })).toBeDefined();
		expect(within(dialog).getByRole('link', { name: 'mapa (exemplo.com)' }).getAttribute('rel')).toBe(
			'noopener noreferrer',
		);
	});

	it('edits a text file in place and saves it by its id as a new version of the same file', async () => {
		installFakeStorage(STORAGE_ACCEPTED);

		const notes = file('01900000-0000-7000-8000-000000000045', ROOT_FOLDER_ID, 'roteiro.md', 64);
		const ticket = {
			uploadId: UPLOAD_ID,
			name: 'roteiro.md',
			url: STORAGE_URL,
			fields: {},
			expiresAt: '2026-10-28T12:10:00.000Z',
		};
		const routes = {
			[`GET ${fillPath(API_PATHS.fileDownload, { fileId: notes.id })}`]: () =>
				okResponse({ url: SIGNED_URL, expiresAt: '2026-10-28T12:05:00.000Z' }),
			[`GET ${new URL(SIGNED_URL).pathname}`]: () => rawResponse('# Lisboa'),
			[`POST ${fillPath(API_PATHS.fileUploads, { fileId: notes.id })}`]: () => ({ status: 201, body: ticket }),
			[`POST ${COMPLETE_PATH}`]: () => okResponse({ ...notes, sizeBytes: 17 }),
		};
		const api = mockDrive({ files: [notes], extraRoutes: routes });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('viewer.openLabel', { name: 'roteiro.md' }) }));

		const dialog = screen.getByRole('dialog', { name: 'roteiro.md' });

		await user.click(within(dialog).getByRole('button', { name: i18n.t('editor.edit') }));

		const editor = await within(dialog).findByRole('textbox', { name: i18n.t('editor.label', { name: 'roteiro.md' }) });

		await user.type(editor, ' e Sintra');

		expect(within(dialog).getByRole('heading', { level: 3, name: 'Lisboa e Sintra' })).toBeDefined();

		await user.click(within(dialog).getByRole('button', { name: i18n.t('editor.save') }));

		expect(await screen.findByText(i18n.t('editor.saved', { name: 'roteiro.md' }))).toBeDefined();
		expect(findRequest(api, 'POST', fillPath(API_PATHS.fileUploads, { fileId: notes.id }))?.body).toEqual({
			sizeBytes: 17,
			baseUpdatedAt: notes.updatedAt,
		});
		// Never by the folder and name it had when the editor opened: those may hold another file by now.
		expect(findRequest(api, 'POST', API_PATHS.uploads)).toBeUndefined();
	});

	it('keeps the text and says so when the file changed since the editor read it', async () => {
		const notes = file('01900000-0000-7000-8000-000000000048', ROOT_FOLDER_ID, 'diario.txt', 16);
		const routes = {
			[`GET ${fillPath(API_PATHS.fileDownload, { fileId: notes.id })}`]: () =>
				okResponse({ url: SIGNED_URL, expiresAt: '2026-10-28T12:05:00.000Z' }),
			[`GET ${new URL(SIGNED_URL).pathname}`]: () => rawResponse('segunda'),
			[`POST ${fillPath(API_PATHS.fileUploads, { fileId: notes.id })}`]: () => errorResponse(409, 'version_conflict'),
		};

		mockDrive({ files: [notes], extraRoutes: routes });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('viewer.openLabel', { name: 'diario.txt' }) }));
		await user.click(screen.getByRole('button', { name: i18n.t('editor.edit') }));

		const editor = await screen.findByRole<HTMLTextAreaElement>('textbox', {
			name: i18n.t('editor.label', { name: 'diario.txt' }),
		});

		await user.type(editor, ', terça');
		await user.click(screen.getByRole('button', { name: i18n.t('editor.save') }));

		expect(await screen.findByText(i18n.t('editor.conflict'))).toBeDefined();
		expect(editor.value).toBe('segunda, terça');
	});

	it('saves once when Ctrl+S comes twice before the first save answers', async () => {
		installFakeStorage(STORAGE_ACCEPTED);

		const notes = file('01900000-0000-7000-8000-000000000049', ROOT_FOLDER_ID, 'pauta.txt', 16);
		const ticket = {
			uploadId: UPLOAD_ID,
			name: 'pauta.txt',
			url: STORAGE_URL,
			fields: {},
			expiresAt: '2026-10-28T12:10:00.000Z',
		};
		const uploadPath = fillPath(API_PATHS.fileUploads, { fileId: notes.id });
		const routes = {
			[`GET ${fillPath(API_PATHS.fileDownload, { fileId: notes.id })}`]: () =>
				okResponse({ url: SIGNED_URL, expiresAt: '2026-10-28T12:05:00.000Z' }),
			[`GET ${new URL(SIGNED_URL).pathname}`]: () => rawResponse('item'),
			[`POST ${uploadPath}`]: () => ({ status: 201, body: ticket }),
			[`POST ${COMPLETE_PATH}`]: () => okResponse(notes),
		};
		const api = mockDrive({ files: [notes], extraRoutes: routes });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('viewer.openLabel', { name: 'pauta.txt' }) }));
		await user.click(screen.getByRole('button', { name: i18n.t('editor.edit') }));

		const editor = await screen.findByRole('textbox', { name: i18n.t('editor.label', { name: 'pauta.txt' }) });

		await user.type(editor, ' um');
		// Both before React draws "saving": only a lock outside the render holds the second back.
		fireEvent.keyDown(editor, { key: 's', ctrlKey: true });
		fireEvent.keyDown(editor, { key: 's', ctrlKey: true });

		expect(await screen.findByText(i18n.t('editor.saved', { name: 'pauta.txt' }))).toBeDefined();
		expect(api.requests.filter((request) => request.path === uploadPath)).toHaveLength(1);
	});

	it('keeps the text of a session that ended in the editor, and gives it back after signing in again', async () => {
		let isSessionOpen = true;
		const notes = file('01900000-0000-7000-8000-00000000004a', ROOT_FOLDER_ID, 'carta.txt', 16);
		const uploadPath = fillPath(API_PATHS.fileUploads, { fileId: notes.id });
		const routes = {
			[`GET ${API_PATHS.me}`]: () => (isSessionOpen ? okResponse(ANA) : errorResponse(401, 'unauthorized')),
			[`GET ${fillPath(API_PATHS.fileDownload, { fileId: notes.id })}`]: () =>
				okResponse({ url: SIGNED_URL, expiresAt: '2026-10-28T12:05:00.000Z' }),
			[`GET ${new URL(SIGNED_URL).pathname}`]: () => rawResponse('Querida Ana'),
			[`POST ${uploadPath}`]: () => {
				// Expired while the person wrote.
				isSessionOpen = false;

				return errorResponse(401, 'unauthorized');
			},
		};
		const user = userEvent.setup();

		mockDrive({ files: [notes], extraRoutes: routes });
		renderRoute(ROUTES.home);
		await user.click(await screen.findByRole('button', { name: i18n.t('viewer.openLabel', { name: 'carta.txt' }) }));
		await user.click(screen.getByRole('button', { name: i18n.t('editor.edit') }));
		await user.type(
			await screen.findByRole('textbox', { name: i18n.t('editor.label', { name: 'carta.txt' }) }),
			', tudo bem?',
		);
		await user.click(screen.getByRole('button', { name: i18n.t('editor.save') }));

		expect(await screen.findByRole('button', { name: i18n.t('signIn.action') })).toBeDefined();

		// Signed in again: the app starts over, as after signing in through the form.
		cleanup();
		isSessionOpen = true;
		renderRoute(ROUTES.home);
		await user.click(await screen.findByRole('button', { name: i18n.t('viewer.openLabel', { name: 'carta.txt' }) }));
		await user.click(screen.getByRole('button', { name: i18n.t('editor.edit') }));

		const editor = await screen.findByRole<HTMLTextAreaElement>('textbox', {
			name: i18n.t('editor.label', { name: 'carta.txt' }),
		});

		expect(editor.value).toBe('Querida Ana, tudo bem?');
		expect(screen.getByText(i18n.t('editor.restored'))).toBeDefined();
		// Given back once: from here the editor holds it, as any unsaved change.
		expect(sessionStorage.length).toBe(0);
	});

	it('asks before closing an editor with unsaved changes', async () => {
		const notes = file('01900000-0000-7000-8000-000000000046', ROOT_FOLDER_ID, 'lista.txt', 16);
		const routes = {
			[`GET ${fillPath(API_PATHS.fileDownload, { fileId: notes.id })}`]: () =>
				okResponse({ url: SIGNED_URL, expiresAt: '2026-10-28T12:05:00.000Z' }),
			[`GET ${new URL(SIGNED_URL).pathname}`]: () => rawResponse('pão'),
		};

		mockDrive({ files: [notes], extraRoutes: routes });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('viewer.openLabel', { name: 'lista.txt' }) }));
		await user.click(screen.getByRole('button', { name: i18n.t('editor.edit') }));
		await user.type(
			await screen.findByRole('textbox', { name: i18n.t('editor.label', { name: 'lista.txt' }) }),
			', café',
		);
		await user.click(screen.getByRole('button', { name: i18n.t('viewer.close') }));

		const confirm = screen.getByRole('dialog', { name: i18n.t('editor.discardTitle') });

		await user.click(within(confirm).getByRole('button', { name: i18n.t('editor.discard') }));

		expect(screen.queryByRole('dialog', { name: 'lista.txt' })).toBeNull();
	});

	it('creates a text file from New and opens it in the editor', async () => {
		installFakeStorage(STORAGE_ACCEPTED);

		const routes = {
			[`GET ${fillPath(API_PATHS.fileDownload, { fileId: UPLOAD_ID })}`]: () =>
				okResponse({ url: SIGNED_URL, expiresAt: '2026-10-28T12:05:00.000Z' }),
			[`GET ${new URL(SIGNED_URL).pathname}`]: () => rawResponse('\n'),
		};
		const api = mockDrive({ extraRoutes: routes });

		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('newMenu.label') }));
		await user.click(screen.getByRole('button', { name: i18n.t('newText.title.txt') }));

		const name = screen.getByRole<HTMLInputElement>('textbox', { name: i18n.t('folders.nameDialog.nameLabel') });
		const stemLength = i18n.t('newText.defaultName').length;

		// The name is ready to be typed over, the extension kept.
		expect(name.value).toBe(`${i18n.t('newText.defaultName')}.txt`);
		expect([name.selectionStart, name.selectionEnd]).toEqual([0, stemLength]);
		await user.type(name, 'compras', { initialSelectionStart: 0, initialSelectionEnd: stemLength });
		await user.click(screen.getByRole('button', { name: i18n.t('folders.nameDialog.submitCreate') }));

		expect(await screen.findByRole('textbox', { name: i18n.t('editor.label', { name: 'compras.txt' }) })).toBeDefined();
		expect(findRequest(api, 'POST', API_PATHS.uploads)?.body).toMatchObject({
			parentId: ROOT_FOLDER_ID,
			name: 'compras.txt',
			onConflict: 'fail',
		});
	});

	it('guards unsaved changes from a reload and from leaving the page', async () => {
		const notes = file('01900000-0000-7000-8000-000000000047', ROOT_FOLDER_ID, 'mercado.txt', 16);
		const routes = {
			[`GET ${fillPath(API_PATHS.fileDownload, { fileId: notes.id })}`]: () =>
				okResponse({ url: SIGNED_URL, expiresAt: '2026-10-28T12:05:00.000Z' }),
			[`GET ${new URL(SIGNED_URL).pathname}`]: () => rawResponse('pão'),
		};

		mockDrive({ files: [notes], extraRoutes: routes });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('viewer.openLabel', { name: 'mercado.txt' }) }));
		await user.click(screen.getByRole('button', { name: i18n.t('editor.edit') }));
		await user.type(
			await screen.findByRole('textbox', { name: i18n.t('editor.label', { name: 'mercado.txt' }) }),
			', leite',
		);

		const reload = new Event('beforeunload', { cancelable: true });

		window.dispatchEvent(reload);
		expect(reload.defaultPrevented).toBe(true);

		await user.click(screen.getByRole('link', { name: i18n.t('nav.recent') }));

		const confirm = await screen.findByRole('dialog', { name: i18n.t('editor.discardTitle') });

		await user.click(within(confirm).getByRole('button', { name: i18n.t('editor.discard') }));

		expect(await screen.findByRole('heading', { level: 1, name: i18n.t('nav.recent') })).toBeDefined();
	});

	it('shows a CSV file as a numbered table, its size above and its numbers to the right', async () => {
		const sheet = file('01900000-0000-7000-8000-000000000044', ROOT_FOLDER_ID, 'gastos.csv', 32);
		const routes = {
			[`GET ${fillPath(API_PATHS.fileDownload, { fileId: sheet.id })}`]: () =>
				okResponse({ url: SIGNED_URL, expiresAt: '2026-10-28T12:05:00.000Z' }),
			[`GET ${new URL(SIGNED_URL).pathname}`]: () => rawResponse('mes;valor\nout;120,50'),
		};

		mockDrive({ files: [sheet], extraRoutes: routes });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('viewer.openLabel', { name: 'gastos.csv' }) }));

		const table = await within(screen.getByRole('dialog', { name: 'gastos.csv' })).findByRole('table', {
			name: 'gastos.csv',
		});

		expect(within(table).getByRole('columnheader', { name: 'valor' })).toBeDefined();
		expect(within(table).getByRole('cell', { name: '120,50' }).hasAttribute('data-numeric')).toBe(true);
		expect(within(table).getByRole('cell', { name: 'out' }).hasAttribute('data-numeric')).toBe(false);
		expect(within(table).getByRole('rowheader', { name: '1' })).toBeDefined();
		expect(
			screen.getByText(`${i18n.t('preview.rows', { count: 1 })} · ${i18n.t('preview.columns', { count: 2 })}`),
		).toBeDefined();
	});

	it('draws a Word file as itself, with its headings announced and no way for it to run script', async () => {
		const letter = file('01900000-0000-7000-8000-000000000045', ROOT_FOLDER_ID, 'carta.docx', 512);
		const routes = {
			[`GET ${fillPath(API_PATHS.fileDownload, { fileId: letter.id })}`]: () =>
				okResponse({ url: SIGNED_URL, expiresAt: '2026-10-28T12:05:00.000Z' }),
			[`GET ${new URL(SIGNED_URL).pathname}`]: () => rawResponse(letterDocx()),
		};

		mockDrive({ files: [letter], extraRoutes: routes });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('viewer.openLabel', { name: 'carta.docx' }) }));

		const dialog = screen.getByRole('dialog', { name: 'carta.docx' });
		const frame = await within(dialog).findByTitle('carta.docx', undefined, WORD_RENDER_TIMEOUT);
		const page = new DOMParser().parseFromString(frame.getAttribute('srcdoc') ?? '', 'text/html');
		const sandbox = (frame.getAttribute('sandbox') ?? '').split(' ');

		expect(page.body.textContent).toContain('a partir de 30 de novembro');
		expect(page.querySelector('[role="heading"]')?.textContent).toBe('Carta de demissão');
		expect(page.querySelector('script, iframe')).toBeNull();
		expect(page.querySelector('a')?.hasAttribute('href')).toBe(false);
		// No scripts nor the app's origin inside the frame, and nothing it may fetch from outside.
		expect(sandbox).not.toContain('allow-scripts');
		expect(sandbox).not.toContain('allow-same-origin');
		expect(page.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content')).toContain(
			"default-src 'none'",
		);
	});

	it('shows a workbook one sheet at a time, its tabs moved through with the arrow keys', async () => {
		const workbook = file('01900000-0000-7000-8000-000000000048', ROOT_FOLDER_ID, 'orcamento.xlsx', 2048);
		const routes = {
			[`GET ${fillPath(API_PATHS.fileDownload, { fileId: workbook.id })}`]: () =>
				okResponse({ url: SIGNED_URL, expiresAt: '2026-10-28T12:05:00.000Z' }),
			[`GET ${new URL(SIGNED_URL).pathname}`]: () => rawResponse(budgetXlsx()),
		};

		mockDrive({ files: [workbook], extraRoutes: routes });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(
			await screen.findByRole('button', { name: i18n.t('viewer.openLabel', { name: 'orcamento.xlsx' }) }),
		);

		const dialog = screen.getByRole('dialog', { name: 'orcamento.xlsx' });
		const outubro = await within(dialog).findByRole('tab', { name: 'Outubro' });

		expect(outubro.getAttribute('aria-selected')).toBe('true');
		expect(within(dialog).getByRole('cell', { name: '120' }).hasAttribute('data-numeric')).toBe(true);
		await user.click(outubro);
		await user.keyboard('{ArrowRight}');

		const novembro = within(dialog).getByRole('tab', { name: 'Novembro' });

		expect(novembro.getAttribute('aria-selected')).toBe('true');
		expect(document.activeElement).toBe(novembro);
		expect(within(dialog).getByRole('cell', { name: 'Farmácia' })).toBeDefined();
	});

	it('offers the download when the preview cannot read the file', async () => {
		mockDrive({
			files: [CONTRACT],
			extraRoutes: { [`GET ${CONTRACT_DOWNLOAD_PATH}`]: () => errorResponse(404, 'not_found') },
		});
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('button', { name: i18n.t('viewer.openLabel', { name: 'contrato.pdf' }) }));

		const dialog = screen.getByRole('dialog', { name: 'contrato.pdf' });

		expect(await within(dialog).findByText(i18n.t('preview.failed'))).toBeDefined();
		expect(within(dialog).getAllByRole('button', { name: i18n.t('folders.download') }).length).toBeGreaterThan(0);
	});

	it('follows the download link the API signs', async () => {
		const routes = {
			[`GET ${CONTRACT_DOWNLOAD_PATH}`]: () => okResponse({ url: SIGNED_URL, expiresAt: '2026-10-28T12:05:00.000Z' }),
		};

		mockDrive({ files: [CONTRACT], extraRoutes: routes });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'contrato.pdf', i18n.t('folders.download'));

		await vi.waitFor(() => expect(navigateTo).toHaveBeenCalledWith(SIGNED_URL));
	});

	it('downloads each selected file from the selection bar, leaving the folders out', async () => {
		const notes = file('01900000-0000-7000-8000-000000000021', ROOT_FOLDER_ID, 'notas.txt', 12);
		const notesUrl = 'http://storage.test/archeion-files/objects/def?X-Amz-Signature=uvw';
		const expiresAt = '2026-10-28T12:05:00.000Z';
		const routes = {
			[`GET ${CONTRACT_DOWNLOAD_PATH}`]: () => okResponse({ url: SIGNED_URL, expiresAt }),
			[`GET ${fillPath(API_PATHS.fileDownload, { fileId: notes.id })}`]: () => okResponse({ url: notesUrl, expiresAt }),
		};

		vi.mocked(navigateTo).mockClear();
		mockDrive({ files: [CONTRACT, notes], extraRoutes: routes });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await user.click(await screen.findByRole('checkbox', { name: i18n.t('bulk.selectAll') }));
		await user.click(screen.getByRole('button', { name: i18n.t('bulk.downloadFilesOnly') }));

		await vi.waitFor(() =>
			expect(vi.mocked(navigateTo).mock.calls.map(([url]) => url)).toEqual([SIGNED_URL, notesUrl]),
		);
	});

	it('says so when a download link cannot be had', async () => {
		mockDrive({
			files: [CONTRACT],
			extraRoutes: { [`GET ${CONTRACT_DOWNLOAD_PATH}`]: () => errorResponse(404, 'not_found') },
		});
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'contrato.pdf', i18n.t('folders.download'));

		expect(await screen.findByText(i18n.t('folders.errors.downloadFailed', { name: 'contrato.pdf' }))).toBeDefined();
	});

	describe('sharing', () => {
		const LINKS_PATH = fillPath(API_PATHS.fileShareLinks, { fileId: CONTRACT.id });
		// A token's 43 base64url characters, plainly made up.
		const TOKEN = 'A'.repeat(43);
		const LINK = {
			id: '01900000-0000-7000-8000-0000000000d1',
			expiresAt: '2026-11-04T12:00:00.000Z',
			createdAt: '2026-10-28T12:00:00.000Z',
			hasPassword: true,
			maxAccesses: 5,
			accessCount: 2,
			lastAccessedAt: '2026-10-28T11:00:00.000Z',
		};

		function mockSharing(): ReturnType<typeof mockDrive> {
			let links: ReadonlyArray<typeof LINK> = [];
			const routes = {
				[`GET ${LINKS_PATH}`]: () => okResponse({ items: links }),
				[`POST ${LINKS_PATH}`]: () => {
					links = [LINK];

					return { status: 201, body: { link: LINK, token: TOKEN } };
				},
				[`POST ${fillPath(API_PATHS.shareLinkRevoke, { linkId: LINK.id })}`]: () => {
					links = [];

					return { status: 204, body: null };
				},
			};

			return mockDrive({ files: [CONTRACT], extraRoutes: routes });
		}

		async function openShareDialog(): Promise<HTMLElement> {
			const user = userEvent.setup();

			await pickRowAction(user, 'contrato.pdf', i18n.t('shares.share'));

			return screen.getByRole('dialog', { name: i18n.t('shares.dialog.title', { name: 'contrato.pdf' }) });
		}

		it('makes a link that expires when asked, and shows it once', async () => {
			const api = mockSharing();

			renderRoute(ROUTES.home);

			const user = userEvent.setup();
			const dialog = await openShareDialog();

			await chooseOption(
				user,
				within(dialog).getByRole('combobox', { name: i18n.t('shares.dialog.expiryLabel') }),
				i18n.t('shares.dialog.expiry.day'),
			);
			await chooseOption(
				user,
				within(dialog).getByRole('combobox', { name: i18n.t('shares.dialog.limitLabel') }),
				i18n.t('shares.dialog.limit.five'),
			);
			await user.type(within(dialog).getByLabelText(i18n.t('shares.dialog.passwordLabel')), 'lisboa2026');
			await user.click(within(dialog).getByRole('button', { name: i18n.t('shares.dialog.create') }));

			const field = await within(dialog).findByLabelText(i18n.t('shares.dialog.newLinkLabel'));

			expect(field).toHaveProperty('value', `${window.location.origin}/s/${TOKEN}`);
			// Shown once: the focus goes to copying it, and the button tells it will not show again.
			const copy = within(dialog).getByRole('button', { name: i18n.t('shares.dialog.copy') });

			expect(document.activeElement).toBe(copy);
			expect(document.getElementById(copy.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
				i18n.t('shares.dialog.shownOnce'),
			);
			expect(findRequest(api, 'POST', LINKS_PATH)?.body).toEqual({
				expiresInSeconds: 86_400,
				password: 'lisboa2026',
				maxAccesses: 5,
			});
			expect(await within(dialog).findByRole('button', { name: /Revogar o link que expira em/ })).toBeDefined();
			// How the link is used: protected, two of its five accesses given.
			expect(within(dialog).getByText(i18n.t('shares.dialog.withPassword'))).toBeDefined();
			expect(within(dialog).getByText(i18n.t('shares.dialog.accessesOf', { count: 2, limit: 5 }))).toBeDefined();
		});

		it('says a password too short beside its field, and sends nothing', async () => {
			const api = mockSharing();

			renderRoute(ROUTES.home);

			const user = userEvent.setup();
			const dialog = await openShareDialog();
			const passwordField = within(dialog).getByLabelText(i18n.t('shares.dialog.passwordLabel'));

			await user.type(passwordField, '123');
			await user.click(within(dialog).getByRole('button', { name: i18n.t('shares.dialog.create') }));

			expect(passwordField.getAttribute('aria-invalid')).toBe('true');
			// The field takes the focus, so a screen reader reads the error tied to it.
			expect(document.activeElement).toBe(passwordField);
			expect(within(dialog).getByText(i18n.t('shares.dialog.passwordShort', { count: 8 }))).toBeDefined();
			expect(findRequest(api, 'POST', LINKS_PATH)).toBeUndefined();

			const show = within(dialog).getByRole('button', { name: i18n.t('passwordInput.show') });

			expect(passwordField.getAttribute('type')).toBe('password');
			await user.click(show);
			expect(passwordField.getAttribute('type')).toBe('text');
			expect(show.getAttribute('aria-pressed')).toBe('true');
		});

		it('revokes an active link', async () => {
			mockSharing();
			renderRoute(ROUTES.home);

			const user = userEvent.setup();
			const dialog = await openShareDialog();

			await user.click(within(dialog).getByRole('button', { name: i18n.t('shares.dialog.create') }));
			await user.click(await within(dialog).findByRole('button', { name: /Revogar o link que expira em/ }));

			// Irreversible, so it asks first, naming the file.
			const confirm = await screen.findByRole('dialog', { name: i18n.t('shares.revokeConfirm.title') });

			expect(within(confirm).getByText(/contrato\.pdf/)).toBeDefined();
			await user.click(within(confirm).getByRole('button', { name: i18n.t('shares.revokeConfirm.confirm') }));

			expect(await screen.findByText(i18n.t('shares.toasts.revoked'))).toBeDefined();
			expect(await within(dialog).findByText(i18n.t('shares.dialog.none'))).toBeDefined();
		});

		it('explains the limit of active links', async () => {
			mockDrive({
				files: [CONTRACT],
				extraRoutes: {
					[`GET ${LINKS_PATH}`]: () => okResponse({ items: [] }),
					[`POST ${LINKS_PATH}`]: () => errorResponse(409, 'link_limit_reached'),
				},
			});
			renderRoute(ROUTES.home);

			const user = userEvent.setup();
			const dialog = await openShareDialog();

			await user.click(within(dialog).getByRole('button', { name: i18n.t('shares.dialog.create') }));

			expect(await screen.findByText(i18n.t('shares.errors.limitReached'))).toBeDefined();
		});
	});

	it('renames a file, and explains why another type of extension is refused', async () => {
		mockDrive({
			files: [CONTRACT],
			extraRoutes: {
				[`PATCH ${fillPath(API_PATHS.node, { nodeId: CONTRACT.id })}`]: () =>
					errorResponse(400, 'file_type_not_allowed'),
			},
		});
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'contrato.pdf', i18n.t('folders.rename'));

		const dialog = screen.getByRole('dialog', { name: i18n.t('folders.nameDialog.renameTitle.file') });
		const input = within(dialog).getByLabelText(i18n.t('folders.nameDialog.nameLabel'));

		await user.clear(input);
		await user.type(input, 'contrato.exe');
		await user.click(within(dialog).getByRole('button', { name: i18n.t('folders.nameDialog.submitRename') }));

		expect(await within(dialog).findByText(i18n.t('folders.errors.fileTypeNotAllowed'))).toBeDefined();
		expect(input.getAttribute('aria-invalid')).toBe('true');
	});

	it('offers only folders as destinations when moving a file', async () => {
		mockDrive({ files: [CONTRACT, file('01900000-0000-7000-8000-000000000021', ROOT_FOLDER_ID, 'outro.pdf', 10)] });
		renderRoute(ROUTES.home);

		const user = userEvent.setup();

		await pickRowAction(user, 'contrato.pdf', i18n.t('folders.move'));

		const dialog = screen.getByRole('dialog', { name: i18n.t('folders.moveDialog.title', { name: 'contrato.pdf' }) });

		expect(
			await within(dialog).findByRole('button', { name: i18n.t('folders.moveDialog.open', { name: 'Trabalho' }) }),
		).toBeDefined();
		expect(
			within(dialog).queryByRole('button', { name: i18n.t('folders.moveDialog.open', { name: 'outro.pdf' }) }),
		).toBeNull();
	});

	it('has no automatically detectable accessibility violations with the upload panel open', async () => {
		installFakeStorage(STORAGE_ACCEPTED);
		mockDrive({ files: [CONTRACT] });
		renderRoute(ROUTES.home);
		await chooseFiles(new File(['x'], 'pagina.html'));
		await screen.findByText(/^Este tipo de arquivo não é aceito\./u);

		await expectNoAxeViolations();
	});
});

// The browser asks before closing the tab when a beforeunload listener cancels the event.
function isLeavingThePageQuestioned(): boolean {
	const event = new Event('beforeunload', { cancelable: true });

	window.dispatchEvent(event);

	return event.defaultPrevented;
}

async function expectAnnouncement(text: string): Promise<void> {
	await screen.findByText(text, { selector: '.visually-hidden' });

	expect(liveAnnouncement()).toBe(text);
}

// A small but complete .docx: a title, a paragraph, and a link whose target is a script.
function letterDocx(): Uint8Array<ArrayBuffer> {
	const contentTypes =
		'<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
		'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
		'<Default Extension="xml" ContentType="application/xml"/>' +
		'<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
	const packageRels =
		'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
		'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
	const documentRels =
		'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
		'<Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="javascript:alert(1)" TargetMode="External"/></Relationships>';
	const body =
		'<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>' +
		'<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t>Carta de demissão</w:t></w:r></w:p>' +
		'<w:p><w:r><w:t xml:space="preserve">Venho pedir demissão a partir de 30 de novembro. </w:t></w:r><w:hyperlink r:id="rId9"><w:r><w:t>clique</w:t></w:r></w:hyperlink></w:p>' +
		'</w:body></w:document>';
	const zipped = zipSync({
		'[Content_Types].xml': strToU8(contentTypes),
		'_rels/.rels': strToU8(packageRels),
		'word/_rels/document.xml.rels': strToU8(documentRels),
		'word/document.xml': strToU8(body),
	});

	return new Uint8Array(zipped);
}

// A two-sheet workbook with inline strings: enough for the sheet reader.
function budgetXlsx(): Uint8Array<ArrayBuffer> {
	const relsNs = 'http://schemas.openxmlformats.org/package/2006/relationships';
	const sheetType = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet';
	const mainNs = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
	const cell = (ref: string, value: string | number): string =>
		typeof value === 'number'
			? `<c r="${ref}"><v>${String(value)}</v></c>`
			: `<c r="${ref}" t="inlineStr"><is><t>${value}</t></is></c>`;
	const sheet = (rows: ReadonlyArray<readonly [string, string | number]>): string =>
		`<?xml version="1.0"?><worksheet xmlns="${mainNs}"><sheetData>` +
		rows
			.map(
				([label, value], index) =>
					`<row r="${String(index + 1)}">${cell(`A${String(index + 1)}`, label)}${cell(`B${String(index + 1)}`, value)}</row>`,
			)
			.join('') +
		'</sheetData></worksheet>';
	const zipped = zipSync({
		'[Content_Types].xml': strToU8(
			'<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
				'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
				'<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
				'<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
				'<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
		),
		'_rels/.rels': strToU8(
			`<?xml version="1.0"?><Relationships xmlns="${relsNs}"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
		),
		'xl/workbook.xml': strToU8(
			`<?xml version="1.0"?><workbook xmlns="${mainNs}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>` +
				'<sheet name="Outubro" sheetId="1" r:id="rId1"/><sheet name="Novembro" sheetId="2" r:id="rId2"/></sheets></workbook>',
		),
		'xl/_rels/workbook.xml.rels': strToU8(
			`<?xml version="1.0"?><Relationships xmlns="${relsNs}"><Relationship Id="rId1" Type="${sheetType}" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${sheetType}" Target="worksheets/sheet2.xml"/></Relationships>`,
		),
		'xl/worksheets/sheet1.xml': strToU8(
			sheet([
				['Gasto', 'Valor'],
				['Mercado', 120],
			]),
		),
		'xl/worksheets/sheet2.xml': strToU8(
			sheet([
				['Gasto', 'Valor'],
				['Farmácia', 62],
			]),
		),
	});

	return new Uint8Array(zipped);
}
