import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_PATHS, fillPath, nodeDetailsSchema, type NodeDetails } from '@archeion/shared';

import { buildWorkerTasks, type WorkerTasks } from '../../../composition/workerTasks';
import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, QUIET_FAILURE_LOG, type TestApp } from '../../../test/buildTestApp';
import { jpegTakenAt, pdfWithPages, SAMPLE_FILES } from '../../../test/sampleFiles';

const ONE_DAY_SECONDS = 24 * 3600;

describe('the details of an item', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let tasks: WorkerTasks;
	let ana: Person;

	beforeEach(async () => {
		testApp = await buildTestApp();
		actions = createApiActions(testApp);
		tasks = buildWorkerTasks({
			pool: testApp.database.pool,
			storage: testApp.storage.storage,
			contentSigner: testApp.storage.signer,
			failureLog: QUIET_FAILURE_LOG,
		});
		ana = await actions.signInPerson('ana@example.com');
	});

	afterEach(async () => {
		await testApp.close();
	});

	async function readDetails(person: Person, nodeId: string): Promise<NodeDetails> {
		const response = await actions.send(person, 'GET', fillPath(API_PATHS.nodeDetails, { nodeId }));

		expect(response.statusCode).toBe(200);

		return nodeDetailsSchema.parse(response.json());
	}

	async function indexAll(): Promise<void> {
		let round = await tasks.indexUnreadContents();

		while (round.indexed > 0) {
			round = await tasks.indexUnreadContents();
		}
	}

	it('counts what a folder holds, subfolders included, and leaves the trash out', async () => {
		const work = await actions.createFolder(ana, ana.rootFolderId, 'Trabalho');
		const reports = await actions.createFolder(ana, work.id, 'Relatórios');
		const report = await actions.uploadFile(ana, reports.id, 'relatorio.pdf', SAMPLE_FILES.pdf);
		const photo = await actions.uploadFile(ana, work.id, 'foto.png', SAMPLE_FILES.png);
		const old = await actions.uploadFile(ana, work.id, 'velho.txt', new TextEncoder().encode('velho'));

		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: old.id }));

		expect(await readDetails(ana, work.id)).toEqual({
			kind: 'folder',
			childCount: 2,
			folderCount: 1,
			fileCount: 2,
			totalBytes: report.sizeBytes + photo.sizeBytes,
		});
		expect(await readDetails(ana, reports.id)).toMatchObject({ childCount: 1, folderCount: 0, fileCount: 1 });
	});

	it('describes a file by its type, versions, active links and what was read from it', async () => {
		// Plain ASCII: the test PDF's font has no accents.
		const pages = ['Contrato de aluguel entre as partes.', 'Clausula segunda: o reajuste anual.'];
		const contract = await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', pdfWithPages(pages));

		await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', pdfWithPages(pages), 'replace');
		await actions.send(ana, 'POST', fillPath(API_PATHS.fileShareLinks, { fileId: contract.id }), { expiresInSeconds: ONE_DAY_SECONDS });

		expect(await readDetails(ana, contract.id)).toMatchObject({ kind: 'file', contentType: 'application/pdf', versionCount: 1, activeLinkCount: 1 });
		expect(await readDetails(ana, contract.id)).toMatchObject({ content: { status: 'unread' } });

		await indexAll();

		expect(await readDetails(ana, contract.id)).toMatchObject({
			content: {
				status: 'ready',
				excerpt: 'Contrato de aluguel entre as partes. Clausula segunda: o reajuste anual.',
				wordCount: 11,
				pageCount: 2,
				slideCount: null,
				takenAt: null,
			},
		});
	});

	it('gives the date a photo was taken, and says when a file has nothing to read', async () => {
		const photo = await actions.uploadFile(ana, ana.rootFolderId, 'praia.jpg', jpegTakenAt('2025:07:14 18:30:00'));
		const archive = await actions.uploadFile(ana, ana.rootFolderId, 'pacote.zip', SAMPLE_FILES.zip);

		await indexAll();

		const photoDetails = await readDetails(ana, photo.id);

		expect(photoDetails).toMatchObject({ content: { status: 'ready', excerpt: '', wordCount: 0, pageCount: null } });
		expect(photoDetails.kind === 'file' && photoDetails.content.status === 'ready' && photoDetails.content.takenAt).not.toBeNull();
		expect(await readDetails(ana, archive.id)).toMatchObject({ content: { status: 'unreadable' } });
	});

	it('answers 404 for an item of someone else and for one in the trash', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const file = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', new TextEncoder().encode('notas'));
		const folder = await actions.createFolder(ana, ana.rootFolderId, 'Casa');

		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: folder.id }));

		const othersFile = await actions.send(bruno, 'GET', fillPath(API_PATHS.nodeDetails, { nodeId: file.id }));
		const trashed = await actions.send(ana, 'GET', fillPath(API_PATHS.nodeDetails, { nodeId: folder.id }));

		expect([othersFile.statusCode, trashed.statusCode]).toEqual([404, 404]);
		expect(errorCodeOf(othersFile)).toBe('not_found');
	});
});
