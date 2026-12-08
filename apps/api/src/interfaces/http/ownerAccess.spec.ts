import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';

import {
	API_PATHS,
	fileVersionListSchema,
	fillPath,
	MIN_SHARE_LINK_SECONDS,
	nodeCopySchema,
	rewindJobStartedSchema,
	rewindPlanSchema,
	sessionListSchema,
	trashedNodesResponseSchema,
	uploadTicketSchema,
	type PathParams,
} from '@archeion/shared';

import { buildWorkerTasks } from '../../composition/workerTasks';
import { createApiActions, type ApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, QUIET_FAILURE_LOG, type TestApp } from '../../test/buildTestApp';
import { SAMPLE_FILES } from '../../test/sampleFiles';
import { createScriptedAssistant, type ScriptedAssistant } from '../../test/scriptedAssistantModel';

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

// One request of Bruno's, and the route template it lands on.
type Attempt = { readonly method: Method; readonly route: string; readonly url: string; readonly body?: object };

// One of each thing of Ana's a route can point at.
type AnaDrive = {
	readonly folderId: string;
	readonly fileId: string;
	readonly fileUpdatedAt: string;
	readonly imageId: string;
	readonly trashedFileId: string;
	readonly batchId: string;
	readonly uploadId: string;
	readonly versionId: string;
	readonly copyJobId: string;
	readonly rewindAt: string;
	readonly rewindJobId: string;
	readonly shareLinkId: string;
	readonly uploadLinkId: string;
	readonly folderLinkId: string;
	readonly albumLinkId: string;
	readonly collectionId: string;
	readonly noteId: string;
	readonly ruleId: string;
	readonly sessionId: string;
};

// Bruno's own, to put Ana's things into his and his into hers.
type BrunoDrive = {
	readonly folderId: string;
	readonly fileId: string;
	readonly collectionId: string;
	readonly ruleId: string;
};

type TableRows = Readonly<Record<string, ReadonlyArray<string>>>;

// What Bruno saw: the route, not the id, so an answer to Ana's id lines up with one to a missing id.
type Answer = { readonly route: string; readonly status: number; readonly body: string };

const FIRST_DRAFT = new TextEncoder().encode('primeira versão');
const SECOND_DRAFT = new TextEncoder().encode('segunda versão, mais longa');
// Apart enough for the moment of the rewind to fall between the two versions.
const TICK_MS = 30;
const UUID_FORMAT = '"format":"uuid"';
// An id nobody has, in place of each of Ana's: what Bruno would get for a guess.
const MISSING_ID = '01900000-0000-7000-8000-00000000dead';
// The routes that take an id only to narrow the caller's own items: someone else's id matches
// nothing, as a missing one does, and the answer is the empty result. Everywhere else it is 404.
const FILTERED_BY_ID = ['POST /api/trash/delete', 'GET /api/search', 'GET /api/search/content', 'GET /api/activity'];
const PATH_PARAM = /:([A-Za-z]+)/g;
// Where nobody's ids go: the steps of an account and the pages of a public link, which take a token.
const WITHOUT_IDS = ['/api/auth/', '/api/public/'];

const withIdSchema = z.object({ id: z.string() });
const createdLinkSchema = z.object({ link: withIdSchema });
const operationSchema = z.object({ requestBody: z.unknown().optional(), parameters: z.unknown().optional() });
const documentSchema = z.object({ paths: z.record(z.string(), z.record(z.string(), operationSchema)) });
const tableColumnsSchema = z.array(z.object({ table_name: z.string(), columns: z.array(z.string()) }));
const rowSchema = z.array(z.object({ row: z.string() }));

describe("someone else's things", () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let assistant: ScriptedAssistant;
	let ana: Person;
	let bruno: Person;
	let anaDrive: AnaDrive;
	let brunoDrive: BrunoDrive;

	beforeAll(async () => {
		assistant = createScriptedAssistant([]);
		testApp = await buildTestApp({}, assistant.model);
		actions = createApiActions(testApp);
		ana = await actions.signInPerson('ana@example.com');
		bruno = await actions.signInPerson('bruno@example.com');
		anaDrive = await buildAnaDrive();
		brunoDrive = await buildBrunoDrive();
	});

	afterAll(async () => {
		await testApp.close();
	});

	async function answerOf(person: Person, method: Method, url: string, body: object | undefined, status: number): Promise<unknown> {
		const response = await actions.send(person, method, url, body);

		expect(response.statusCode, `${method} ${url}`).toBe(status);

		return response.body === '' ? null : response.json();
	}

	function pause(): Promise<void> {
		return new Promise((resolve) => setTimeout(resolve, TICK_MS));
	}

	// The worker's rounds until no copy nor rewind waits.
	async function runWorker(): Promise<void> {
		const tasks = buildWorkerTasks({
			pool: testApp.database.pool,
			storage: testApp.storage.storage,
			contentSigner: testApp.storage.signer,
			failureLog: QUIET_FAILURE_LOG,
		});

		while ((await tasks.runCopyJobs()).status !== 'idle') {
			// Each round copies one file.
		}

		while ((await tasks.runRewindJobs()).status !== 'idle') {
			// Each round runs one rewind.
		}
	}

	async function answersTo(attempts: ReadonlyArray<Attempt>): Promise<ReadonlyArray<Answer>> {
		const answers: Answer[] = [];

		// One after another, as a person would.
		for (const tryOut of attempts) {
			const response = await actions.send(bruno, tryOut.method, tryOut.url, tryOut.body);

			answers.push({ route: tryOut.route, status: response.statusCode, body: response.body });
		}

		return answers;
	}

	async function buildAnaDrive(): Promise<AnaDrive> {
		const work = await actions.createFolder(ana, ana.rootFolderId, 'Trabalho');
		const notes = await actions.uploadFile(ana, work.id, 'notas.txt', FIRST_DRAFT);

		await pause();
		const rewindAt = new Date().toISOString();

		await pause();

		const replaced = await actions.uploadFile(ana, work.id, 'notas.txt', SECOND_DRAFT, 'replace');
		const image = await actions.uploadFile(ana, work.id, 'praia.png', SAMPLE_FILES.png);
		const old = await actions.uploadFile(ana, work.id, 'velho.txt', FIRST_DRAFT);
		const trashed = trashedNodesResponseSchema.parse(await answerOf(ana, 'POST', API_PATHS.nodesTrash, { nodeIds: [old.id] }, 200));
		const pendingUpload = { parentId: work.id, name: 'pendente.txt', sizeBytes: FIRST_DRAFT.length };
		const upload = uploadTicketSchema.parse(await answerOf(ana, 'POST', API_PATHS.uploads, pendingUpload, 201));
		const copy = nodeCopySchema.parse(await answerOf(ana, 'POST', fillPath(API_PATHS.nodeCopy, { nodeId: work.id }), undefined, 202));
		const rewindPath = fillPath(API_PATHS.folderRewind, { folderId: work.id });
		const plan = rewindPlanSchema.parse(await answerOf(ana, 'GET', `${rewindPath}?at=${encodeURIComponent(rewindAt)}`, undefined, 200));
		const rewindRequest = { at: rewindAt, itemIds: plan.versions.map((item) => item.id) };
		const rewind = rewindJobStartedSchema.parse(await answerOf(ana, 'POST', rewindPath, rewindRequest, 202));

		// Her own copy and rewind run now, so what the worker does later is only what Bruno asked for.
		await runWorker();

		const versions = fileVersionListSchema.parse(await answerOf(ana, 'GET', fillPath(API_PATHS.fileVersions, { fileId: notes.id }), undefined, 200));
		const linkRequest = { expiresInSeconds: MIN_SHARE_LINK_SECONDS };
		const shareLink = createdLinkSchema.parse(
			await answerOf(ana, 'POST', fillPath(API_PATHS.fileShareLinks, { fileId: notes.id }), linkRequest, 201),
		);
		const uploadLink = createdLinkSchema.parse(
			await answerOf(ana, 'POST', fillPath(API_PATHS.folderUploadLinks, { folderId: work.id }), linkRequest, 201),
		);
		const folderLink = createdLinkSchema.parse(
			await answerOf(ana, 'POST', fillPath(API_PATHS.folderFolderLinks, { folderId: work.id }), linkRequest, 201),
		);
		const collection = withIdSchema.parse(await answerOf(ana, 'POST', API_PATHS.collections, { name: 'Férias' }, 201));

		await answerOf(ana, 'PUT', fillPath(API_PATHS.collectionItem, { collectionId: collection.id, nodeId: image.id }), undefined, 200);

		const albumLinksPath = fillPath(API_PATHS.collectionAlbumLinks, { collectionId: collection.id });
		const albumLink = createdLinkSchema.parse(await answerOf(ana, 'POST', albumLinksPath, linkRequest, 201));
		const note = withIdSchema.parse(await answerOf(ana, 'POST', fillPath(API_PATHS.nodeNotes, { nodeId: notes.id }), { text: 'Revisar' }, 201));
		const rule = withIdSchema.parse(await answerOf(ana, 'POST', API_PATHS.rules, { nameContains: 'nota', destinationId: work.id }, 201));
		const sessions = sessionListSchema.parse(await answerOf(ana, 'GET', API_PATHS.meSessions, undefined, 200));
		const [version] = versions.items;
		const [session] = sessions.items;

		expect(copy.kind).toBe('folder');
		expect(plan.versions).toHaveLength(1);

		return {
			folderId: work.id,
			fileId: notes.id,
			fileUpdatedAt: replaced.updatedAt,
			imageId: image.id,
			trashedFileId: old.id,
			batchId: trashed.batchIds[0] ?? '',
			uploadId: upload.uploadId,
			versionId: version?.id ?? '',
			copyJobId: copy.kind === 'folder' ? copy.job.id : '',
			rewindAt,
			rewindJobId: rewind.jobId,
			shareLinkId: shareLink.link.id,
			uploadLinkId: uploadLink.link.id,
			folderLinkId: folderLink.link.id,
			albumLinkId: albumLink.link.id,
			collectionId: collection.id,
			noteId: note.id,
			ruleId: rule.id,
			sessionId: session?.id ?? '',
		};
	}

	async function buildBrunoDrive(): Promise<BrunoDrive> {
		const folder = await actions.createFolder(bruno, bruno.rootFolderId, 'Pessoal');
		const file = await actions.uploadFile(bruno, folder.id, 'meu.png', SAMPLE_FILES.png);
		const collection = withIdSchema.parse(await answerOf(bruno, 'POST', API_PATHS.collections, { name: 'Minhas' }, 201));
		const rule = withIdSchema.parse(await answerOf(bruno, 'POST', API_PATHS.rules, { nameContains: 'meu', destinationId: folder.id }, 201));

		return { folderId: folder.id, fileId: file.id, collectionId: collection.id, ruleId: rule.id };
	}

	// What Bruno tries with Ana's ids: on their own, inside a request of his, and his things put into hers.
	function attemptsOf(her: AnaDrive, his: BrunoDrive): ReadonlyArray<Attempt> {
		const file = { fileId: her.fileId };
		const node = { nodeId: her.fileId };
		const folder = { folderId: her.folderId };
		const collection = { collectionId: her.collectionId };
		const version = { fileId: her.fileId, versionId: her.versionId };
		const link = { expiresInSeconds: MIN_SHARE_LINK_SECONDS };

		return [
			attempt('DELETE', API_PATHS.meSession, { sessionId: her.sessionId }),
			attempt('PATCH', API_PATHS.meSession, { sessionId: her.sessionId }, { label: 'Minha' }),
			attempt('POST', API_PATHS.folders, {}, { parentId: her.folderId, name: 'Dentro' }),
			attempt('GET', API_PATHS.folderChildren, folder),
			attempt('GET', API_PATHS.folderPath, folder),
			attempt('PUT', API_PATHS.folderColor, folder, { color: 'red' }),
			attempt('PATCH', API_PATHS.node, node, { name: 'outro.txt' }),
			attempt('PATCH', API_PATHS.node, { nodeId: his.fileId }, { parentId: her.folderId }),
			attempt('POST', API_PATHS.nodesMove, {}, { nodeIds: [her.fileId], parentId: his.folderId }),
			attempt('POST', API_PATHS.nodesMove, {}, { nodeIds: [his.fileId], parentId: her.folderId }),
			attempt('POST', API_PATHS.uploads, {}, { parentId: her.folderId, name: 'meu.txt', sizeBytes: FIRST_DRAFT.length }),
			attempt('POST', API_PATHS.uploadComplete, { uploadId: her.uploadId }),
			attempt('DELETE', API_PATHS.upload, { uploadId: her.uploadId }),
			attempt('POST', API_PATHS.fileUploads, file, { sizeBytes: FIRST_DRAFT.length, baseUpdatedAt: her.fileUpdatedAt }),
			attempt('GET', API_PATHS.fileDownload, file),
			attempt('GET', API_PATHS.fileImage, { fileId: her.imageId }),
			attempt('GET', API_PATHS.trashFileDownload, { fileId: her.trashedFileId }),
			attempt('POST', API_PATHS.fileAccess, file, { kind: 'viewed' }),
			attempt('POST', API_PATHS.nodeCopy, node),
			attempt('GET', API_PATHS.copyJob, { jobId: her.copyJobId }),
			attempt('POST', API_PATHS.nodesTrash, {}, { nodeIds: [her.fileId] }),
			attempt('POST', API_PATHS.nodeTrash, node),
			attempt('POST', API_PATHS.trashRestore, {}, { items: [{ batchId: her.batchId }] }),
			attempt('POST', API_PATHS.trashDelete, {}, { batchIds: [her.batchId] }),
			attempt('GET', API_PATHS.fileShareLinks, file),
			attempt('POST', API_PATHS.fileShareLinks, file, link),
			attempt('POST', API_PATHS.shareLinkRevoke, { linkId: her.shareLinkId }),
			attempt('POST', API_PATHS.shareLinkExtend, { linkId: her.shareLinkId }, link),
			attempt('PUT', API_PATHS.nodeStar, node),
			attempt('DELETE', API_PATHS.nodeStar, node),
			attempt('POST', API_PATHS.nodesStar, {}, { nodeIds: [her.fileId], isStarred: true }),
			withQuery(attempt('GET', API_PATHS.search, {}), { q: 'notas', scope: 'folder', folderId: her.folderId }),
			withQuery(attempt('GET', API_PATHS.searchContent, {}), { q: 'notas', scope: 'folder', folderId: her.folderId }),
			attempt('GET', API_PATHS.nodeDetails, node),
			attempt('GET', API_PATHS.nodeActivity, node),
			withQuery(attempt('GET', API_PATHS.activity, {}), { folderId: her.folderId }),
			withQuery(attempt('GET', API_PATHS.activity, {}), { nodeId: her.fileId }),
			attempt('POST', API_PATHS.folderCollection, folder),
			attempt('GET', API_PATHS.collectionItems, collection),
			attempt('PATCH', API_PATHS.collection, collection, { name: 'Minha' }),
			attempt('DELETE', API_PATHS.collection, collection),
			attempt('PUT', API_PATHS.collectionItem, { collectionId: his.collectionId, nodeId: her.imageId }),
			attempt('PUT', API_PATHS.collectionItem, { collectionId: her.collectionId, nodeId: his.fileId }),
			attempt('DELETE', API_PATHS.collectionItem, { ...collection, nodeId: her.imageId }),
			attempt('POST', API_PATHS.collectionItemMove, { ...collection, nodeId: her.imageId }, { direction: 'down' }),
			attempt('PUT', API_PATHS.collectionCover, collection, { nodeId: her.imageId }),
			attempt('PUT', API_PATHS.collectionCover, { collectionId: his.collectionId }, { nodeId: her.imageId }),
			attempt('GET', API_PATHS.collectionAlbumLinks, collection),
			attempt('POST', API_PATHS.collectionAlbumLinks, collection, link),
			attempt('POST', API_PATHS.albumLinkRevoke, { linkId: her.albumLinkId }),
			attempt('GET', API_PATHS.nodeNotes, node),
			attempt('POST', API_PATHS.nodeNotes, node, { text: 'Meu' }),
			attempt('DELETE', API_PATHS.note, { noteId: her.noteId }),
			attempt('GET', API_PATHS.fileFields, file),
			attempt('POST', API_PATHS.fileFields, file),
			withQuery(attempt('GET', API_PATHS.folderRewind, folder), { at: her.rewindAt }),
			attempt('POST', API_PATHS.folderRewind, folder, { at: her.rewindAt, itemIds: [her.fileId] }),
			attempt('GET', API_PATHS.rewindJob, { jobId: her.rewindJobId }),
			attempt('GET', API_PATHS.fileVersions, file),
			attempt('GET', API_PATHS.fileVersionDownload, version),
			attempt('GET', API_PATHS.fileVersionTexts, version),
			attempt('POST', API_PATHS.fileVersionRestore, version),
			attempt('DELETE', API_PATHS.fileVersion, version),
			withQuery(attempt('GET', API_PATHS.nodeSummary, node), { language: 'pt-BR' }),
			attempt('POST', API_PATHS.nodeSummary, node, { language: 'pt-BR' }),
			attempt('GET', API_PATHS.folderUploadLinks, folder),
			attempt('POST', API_PATHS.folderUploadLinks, folder, link),
			attempt('POST', API_PATHS.uploadLinkRevoke, { linkId: her.uploadLinkId }),
			attempt('GET', API_PATHS.folderFolderLinks, folder),
			attempt('POST', API_PATHS.folderFolderLinks, folder, link),
			attempt('POST', API_PATHS.folderLinkRevoke, { linkId: her.folderLinkId }),
			attempt('POST', API_PATHS.rules, {}, { nameContains: 'meu', destinationId: her.folderId }),
			attempt('PATCH', API_PATHS.rule, { ruleId: her.ruleId }, { isEnabled: false }),
			attempt('PATCH', API_PATHS.rule, { ruleId: his.ruleId }, { destinationId: her.folderId }),
			attempt('POST', API_PATHS.ruleMove, { ruleId: her.ruleId }, { direction: 'down' }),
			attempt('POST', API_PATHS.ruleApply, { ruleId: her.ruleId }),
			attempt('DELETE', API_PATHS.rule, { ruleId: her.ruleId }),
		];
	}

	it('are tried on every route that takes an id', () => {
		const tried = new Set(attemptsOf(anaDrive, brunoDrive).map((tryOut) => tryOut.route));
		const untried = routesTakingIds(testApp).filter((route) => !tried.has(route));

		expect(untried).toEqual([]);
	});

	it('answer anyone else as if they did not exist, and stay as they were', async () => {
		const before = await rowsOf(testApp, ana.id);
		const toHers = await answersTo(attemptsOf(anaDrive, brunoDrive));
		const toMissing = await answersTo(attemptsOf(missingLike(anaDrive), brunoDrive));
		const found = toHers.filter((answer) => answer.status !== 404).map((answer) => answer.route);

		expect(toHers).toEqual(toMissing);
		expect(new Set(found)).toEqual(new Set(FILTERED_BY_ID));
		expect(await rowsOf(testApp, ana.id)).toEqual(before);
		expect(assistant.callCount()).toBe(0);
	});

	it('stay as they were when he names them in a rewind of his own folder, once it runs', async () => {
		const before = await rowsOf(testApp, ana.id);
		const rewind = { at: anaDrive.rewindAt, itemIds: [anaDrive.fileId, anaDrive.imageId, anaDrive.folderId] };

		await answerOf(bruno, 'POST', fillPath(API_PATHS.folderRewind, { folderId: brunoDrive.folderId }), rewind, 202);
		await runWorker();

		expect(await rowsOf(testApp, ana.id)).toEqual(before);
	});
});

function attempt<TPattern extends string>(
	method: Method,
	pattern: TPattern,
	params: Readonly<Record<PathParams<TPattern>, string>>,
	body?: object,
): Attempt {
	return { method, route: `${method} ${pattern.replace(PATH_PARAM, '{$1}')}`, url: fillPath(pattern, params), body };
}

// Ana's drive with every id swapped for one nobody has; the moments stay, so only the ids differ.
function missingLike(drive: AnaDrive): AnaDrive {
	return {
		folderId: MISSING_ID,
		fileId: MISSING_ID,
		fileUpdatedAt: drive.fileUpdatedAt,
		imageId: MISSING_ID,
		trashedFileId: MISSING_ID,
		batchId: MISSING_ID,
		uploadId: MISSING_ID,
		versionId: MISSING_ID,
		copyJobId: MISSING_ID,
		rewindAt: drive.rewindAt,
		rewindJobId: MISSING_ID,
		shareLinkId: MISSING_ID,
		uploadLinkId: MISSING_ID,
		folderLinkId: MISSING_ID,
		albumLinkId: MISSING_ID,
		collectionId: MISSING_ID,
		noteId: MISSING_ID,
		ruleId: MISSING_ID,
		sessionId: MISSING_ID,
	};
}

function withQuery(tryOut: Attempt, query: Readonly<Record<string, string>>): Attempt {
	return { ...tryOut, url: `${tryOut.url}?${new URLSearchParams(query).toString()}` };
}

// "METHOD /path/{param}" of each route whose path, query or body names an item by its id.
function routesTakingIds(testApp: TestApp): ReadonlyArray<string> {
	const document = documentSchema.parse(testApp.app.swagger());

	return Object.entries(document.paths)
		.filter(([path]) => !WITHOUT_IDS.some((prefix) => path.startsWith(prefix)))
		.flatMap(([path, operations]) =>
			Object.entries(operations)
				.filter(([, operation]) => JSON.stringify([operation.requestBody, operation.parameters]).includes(UUID_FORMAT))
				.map(([method]) => `${method.toUpperCase()} ${path}`),
		);
}

// Every row that keeps something of a person: by owner or user, or under one of their items or
// collections. The tables come from the database, so a new one is in without a change here.
async function rowsOf(testApp: TestApp, ownerId: string): Promise<TableRows> {
	const tables = tableColumnsSchema.parse(
		(
			await testApp.database.pool.query(
				"select table_name, array_agg(column_name::text) as columns from information_schema.columns where table_schema = 'public' group by table_name order by table_name",
			)
		).rows,
	);
	const rows: Record<string, ReadonlyArray<string>> = {};

	for (const { table_name: table, columns } of tables) {
		const filter = ownerFilterOf(table, columns);

		if (filter === null) {
			continue;
		}

		const result = await testApp.database.pool.query(`select row_to_json(t)::text as row from "${table}" t where ${filter} order by 1`, [ownerId]);

		rows[table] = rowSchema.parse(result.rows).map(({ row }) => row);
	}

	return rows;
}

function ownerFilterOf(table: string, columns: ReadonlyArray<string>): string | null {
	if (table === 'users') {
		return 'id = $1';
	}

	if (columns.includes('owner_id')) {
		return 'owner_id = $1';
	}

	if (columns.includes('user_id')) {
		return 'user_id = $1';
	}

	if (columns.includes('node_id')) {
		return 'node_id in (select id from nodes where owner_id = $1)';
	}

	if (columns.includes('collection_id')) {
		return 'collection_id in (select id from collections where owner_id = $1)';
	}

	return null;
}
