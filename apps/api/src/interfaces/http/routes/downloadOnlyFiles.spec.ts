import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	createdUploadLinkSchema,
	downloadLinkSchema,
	fileSchema,
	fillPath,
	meResponseSchema,
	uploadTicketSchema,
} from '@archeion/shared';

import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, SAME_ORIGIN, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';

const ONE_DAY_SECONDS = 86_400;
// Bytes no registered type has: a format the app knows nothing about.
const UNKNOWN_BYTES = new TextEncoder().encode('<html><script>alert(1)</script></html>');

describe('files the app has no type for', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let ana: Person;

	afterEach(async () => {
		await testApp.close();
	});

	describe('with download-only files turned off, as by default', () => {
		beforeEach(async () => {
			testApp = await buildTestApp();
			actions = createApiActions(testApp);
			ana = await actions.signInPerson('ana@example.com');
		});

		it('refuses them before anything is uploaded, and says so in /api/me', async () => {
			const start = await actions.send(ana, 'POST', API_PATHS.uploads, {
				parentId: ana.rootFolderId,
				name: 'pagina.html',
				sizeBytes: 10,
			});
			const me = meResponseSchema.parse((await actions.send(ana, 'GET', API_PATHS.me)).json());

			expect(errorCodeOf(start)).toBe('file_type_not_allowed');
			expect(me.acceptsDownloadOnlyFiles).toBe(false);
		});
	});

	describe('with download-only files turned on', () => {
		beforeEach(async () => {
			testApp = await buildTestApp({}, undefined, { DOWNLOAD_ONLY_FILES: 'true' });
			actions = createApiActions(testApp);
			ana = await actions.signInPerson('ana@example.com');
		});

		it('keeps one as bytes with no type, downloaded only as an attachment', async () => {
			const file = await actions.uploadFile(ana, ana.rootFolderId, 'pagina.html', UNKNOWN_BYTES);
			const link = downloadLinkSchema.parse(
				(await actions.send(ana, 'GET', fillPath(API_PATHS.fileDownload, { fileId: file.id }))).json(),
			);
			const download = await fetch(link.url);
			const me = meResponseSchema.parse((await actions.send(ana, 'GET', API_PATHS.me)).json());

			expect(file.contentType).toBe('application/octet-stream');
			expect(download.headers.get('content-type')).toBe('application/octet-stream');
			expect(download.headers.get('content-disposition')).toMatch(/^attachment;/);
			expect(me.acceptsDownloadOnlyFiles).toBe(true);
		});

		it('still checks a name the app knows against its content', async () => {
			const start = await actions.send(ana, 'POST', API_PATHS.uploads, {
				parentId: ana.rootFolderId,
				name: 'falso.pdf',
				sizeBytes: UNKNOWN_BYTES.length,
			});

			expect(start.statusCode).toBe(201);

			const ticket = uploadTicketSchema.parse(start.json());

			await testApp.storage.postToStorage(ticket, UNKNOWN_BYTES);

			const complete = await actions.send(
				ana,
				'POST',
				fillPath(API_PATHS.uploadComplete, { uploadId: ticket.uploadId }),
			);

			expect(errorCodeOf(complete)).toBe('file_content_rejected');
		});

		it('renames one to another unknown name, never to a type the app checks', async () => {
			const file = await actions.uploadFile(ana, ana.rootFolderId, 'dados.bin', UNKNOWN_BYTES);
			const url = fillPath(API_PATHS.node, { nodeId: file.id });
			const renamed = await actions.send(ana, 'PATCH', url, { name: 'dados.dat' });
			const passingForPdf = await actions.send(ana, 'PATCH', url, { name: 'dados.pdf' });

			expect(fileSchema.parse(renamed.json()).name).toBe('dados.dat');
			expect(errorCodeOf(passingForPdf)).toBe('file_type_not_allowed');
		});

		it('keeps refusing them through an upload link, from someone without an account', async () => {
			const created = await actions.send(
				ana,
				'POST',
				fillPath(API_PATHS.folderUploadLinks, { folderId: ana.rootFolderId }),
				{
					expiresInSeconds: ONE_DAY_SECONDS,
				},
			);
			const { token } = createdUploadLinkSchema.parse(created.json());
			const url = fillPath(API_PATHS.publicUploadLinkUploads, { token });
			const payload = { name: 'pagina.html', sizeBytes: UNKNOWN_BYTES.length, password: null };
			const start = await testApp.app.inject({ method: 'POST', url, headers: SAME_ORIGIN, payload });

			expect(errorCodeOf(start)).toBe('file_type_not_allowed');
		});

		it('takes a file of a known type as before', async () => {
			const file = await actions.uploadFile(ana, ana.rootFolderId, 'relatorio.pdf', SAMPLE_FILES.pdf);

			expect(file.contentType).toBe('application/pdf');
		});
	});
});
