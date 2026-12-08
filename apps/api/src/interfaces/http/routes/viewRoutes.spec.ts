import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	createdShareLinkSchema,
	driveActivityPageSchema,
	fillPath,
	itemTypeCountsSchema,
	locatedNodePageSchema,
	nodeActivitySchema,
	nodeSchema,
	sharedSummarySchema,
	similarNamesSchema,
	storageInsightsSchema,
	trashedNodeResponseSchema,
	trashedNodesResponseSchema,
	type ItemTypeCounts,
	type LocatedNodePage,
	type StorageInsights,
} from '@archeion/shared';

import { buildWorkerTasks } from '../../../composition/workerTasks';
import { createApiActions, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, QUIET_FAILURE_LOG, SAME_ORIGIN, type TestApp } from '../../../test/buildTestApp';
import { jpegTakenAt, SAMPLE_FILES } from '../../../test/sampleFiles';

const ONE_DAY_SECONDS = 24 * 3600;

describe('views across folders', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let ana: Person;

	beforeEach(async () => {
		testApp = await buildTestApp();
		actions = createApiActions(testApp);
		ana = await actions.signInPerson('ana@example.com');
	});

	afterEach(async () => {
		await testApp.close();
	});

	async function readPage(person: Person, url: string): Promise<LocatedNodePage> {
		const response = await actions.send(person, 'GET', url);

		expect(response.statusCode).toBe(200);

		return locatedNodePageSchema.parse(response.json());
	}

	async function namesIn(person: Person, url: string): Promise<ReadonlyArray<string>> {
		return (await readPage(person, url)).items.map((item) => item.node.name);
	}

	function star(person: Person, nodeId: string, method: 'PUT' | 'DELETE' = 'PUT'): ReturnType<ApiActions['send']> {
		return actions.send(person, method, fillPath(API_PATHS.nodeStar, { nodeId }));
	}

	describe('favorites', () => {
		it('stars and unstars an item, newest star first, and says where each one is', async () => {
			const home = await actions.createFolder(ana, ana.rootFolderId, 'Casa');
			const contract = await actions.uploadFile(ana, home.id, 'contrato.pdf', SAMPLE_FILES.pdf);

			const starred = await star(ana, contract.id);

			expect(starred.statusCode).toBe(200);
			expect(nodeSchema.parse(starred.json()).isStarred).toBe(true);
			await star(ana, home.id);

			const page = await readPage(ana, API_PATHS.starred);

			expect(page.items.map((item) => item.node.name)).toEqual(['Casa', 'contrato.pdf']);
			expect(page.items[1]?.location).toEqual({ id: home.id, name: 'Casa', isRoot: false });
			expect(page.items[0]?.location.isRoot).toBe(true);

			await star(ana, home.id, 'DELETE');

			expect(await namesIn(ana, API_PATHS.starred)).toEqual(['contrato.pdf']);
		});

		it('keeps the first star when starred again', async () => {
			const first = await actions.createFolder(ana, ana.rootFolderId, 'Primeira');
			const second = await actions.createFolder(ana, ana.rootFolderId, 'Segunda');

			await star(ana, first.id);
			await star(ana, second.id);
			await star(ana, first.id);

			expect(await namesIn(ana, API_PATHS.starred)).toEqual(['Segunda', 'Primeira']);
		});

		it('answers 404 for the root and for an item of someone else, and leaves the trash out', async () => {
			const bruno = await actions.signInPerson('bruno@example.com');
			const notes = await actions.createFolder(ana, ana.rootFolderId, 'Notas');

			expect((await star(ana, ana.rootFolderId)).statusCode).toBe(404);
			expect((await star(bruno, notes.id)).statusCode).toBe(404);

			await star(ana, notes.id);
			await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: notes.id }));

			expect(await namesIn(ana, API_PATHS.starred)).toEqual([]);
		});
	});

	describe('recent files', () => {
		it('lists files only, last changed first, a page at a time', async () => {
			const home = await actions.createFolder(ana, ana.rootFolderId, 'Casa');

			await actions.uploadFile(ana, home.id, 'antigo.pdf', SAMPLE_FILES.pdf);
			await actions.uploadFile(ana, ana.rootFolderId, 'novo.txt', SAMPLE_FILES.text);

			const firstPage = await readPage(ana, `${API_PATHS.recent}?limit=1`);
			const secondPage = await readPage(ana, `${API_PATHS.recent}?limit=1&cursor=${firstPage.nextCursor ?? ''}`);

			expect(firstPage.items.map((item) => item.node.name)).toEqual(['novo.txt']);
			expect(secondPage.items.map((item) => item.node.name)).toEqual(['antigo.pdf']);
			expect(secondPage.nextCursor).toBeNull();
		});

		it('skips nothing changed in the same millisecond as the last item of a page', async () => {
			const first = await actions.uploadFile(ana, ana.rootFolderId, 'primeiro.txt', SAMPLE_FILES.text);
			const second = await actions.uploadFile(ana, ana.rootFolderId, 'segundo.txt', SAMPLE_FILES.text);
			const setChanged = 'update nodes set updated_at = $2::timestamptz where id = $1';

			// One millisecond apart only in the microseconds a JavaScript Date does not keep.
			await testApp.database.pool.query(setChanged, [first.id, '2026-11-05 10:00:00.123456+00']);
			await testApp.database.pool.query(setChanged, [second.id, '2026-11-05 10:00:00.123200+00']);

			const firstPage = await readPage(ana, `${API_PATHS.recent}?limit=1`);
			const secondPage = await readPage(ana, `${API_PATHS.recent}?limit=1&cursor=${firstPage.nextCursor ?? ''}`);

			expect(firstPage.items.map((item) => item.node.name)).toEqual(['primeiro.txt']);
			expect(secondPage.items.map((item) => item.node.name)).toEqual(['segundo.txt']);
		});

		it('refuses a cursor it did not make', async () => {
			const response = await actions.send(ana, 'GET', `${API_PATHS.recent}?cursor=nope`);

			expect(response.statusCode).toBe(400);
		});
	});

	describe('shared files', () => {
		it('lists the files with an active link, until when, and drops one whose links were revoked', async () => {
			const contract = await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', SAMPLE_FILES.pdf);

			await actions.uploadFile(ana, ana.rootFolderId, 'privado.pdf', SAMPLE_FILES.pdf);

			const created = await actions.send(ana, 'POST', fillPath(API_PATHS.fileShareLinks, { fileId: contract.id }), {
				expiresInSeconds: ONE_DAY_SECONDS,
			});
			const { link } = createdShareLinkSchema.parse(created.json());
			const page = await readPage(ana, API_PATHS.shared);

			expect(page.items.map((item) => item.node.name)).toEqual(['contrato.pdf']);
			expect(page.items[0]?.sharedUntil).toBe(link.expiresAt);

			await actions.send(ana, 'POST', fillPath(API_PATHS.shareLinkRevoke, { linkId: link.id }));

			expect(await namesIn(ana, API_PATHS.shared)).toEqual([]);
		});

		it('sums up every shared file, not only a page: how many, and how many stop working soon', async () => {
			const bruno = await actions.signInPerson('bruno@example.com');
			const soon = await actions.uploadFile(ana, ana.rootFolderId, 'logo.pdf', SAMPLE_FILES.pdf);
			const later = await actions.uploadFile(ana, ana.rootFolderId, 'depois.pdf', SAMPLE_FILES.pdf);
			const his = await actions.uploadFile(bruno, bruno.rootFolderId, 'dele.pdf', SAMPLE_FILES.pdf);

			await actions.send(ana, 'POST', fillPath(API_PATHS.fileShareLinks, { fileId: soon.id }), { expiresInSeconds: ONE_DAY_SECONDS });
			// Two links on one file count it once, by the one that lasts longer.
			await actions.send(ana, 'POST', fillPath(API_PATHS.fileShareLinks, { fileId: later.id }), { expiresInSeconds: ONE_DAY_SECONDS });
			await actions.send(ana, 'POST', fillPath(API_PATHS.fileShareLinks, { fileId: later.id }), { expiresInSeconds: 20 * ONE_DAY_SECONDS });
			await actions.send(bruno, 'POST', fillPath(API_PATHS.fileShareLinks, { fileId: his.id }), { expiresInSeconds: ONE_DAY_SECONDS });

			const response = await actions.send(ana, 'GET', API_PATHS.sharedSummary);

			expect(sharedSummarySchema.parse(response.json())).toEqual({ items: 2, expiringSoon: 1 });
		});
	});

	describe('search', () => {
		it('offers the names close to a search that missed them, a typo away, and only those', async () => {
			const bruno = await actions.signInPerson('bruno@example.com');

			await actions.uploadFile(ana, ana.rootFolderId, 'relatório anual.pdf', SAMPLE_FILES.pdf);
			await actions.uploadFile(ana, ana.rootFolderId, 'relatorio-final.pdf', SAMPLE_FILES.pdf);
			await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', SAMPLE_FILES.pdf);
			await actions.uploadFile(bruno, bruno.rootFolderId, 'relatório do bruno.pdf', SAMPLE_FILES.pdf);

			const response = await actions.send(ana, 'GET', `${API_PATHS.searchSimilar}?q=${encodeURIComponent('relatorio')}`);
			const similar = similarNamesSchema.parse(response.json());

			// Both names hold the text, the accent not counting: they are among the results, not offered again.
			expect(similar.items.map((item) => item.node.name)).toEqual([]);

			const typo = await actions.send(ana, 'GET', `${API_PATHS.searchSimilar}?q=${encodeURIComponent('contarto')}`);

			expect(similarNamesSchema.parse(typo.json()).items.map((item) => item.node.name)).toEqual(['contrato.pdf']);
		});

		it('finds folders and files by part of the name, ignoring case, in any folder', async () => {
			const home = await actions.createFolder(ana, ana.rootFolderId, 'Contratos');

			await actions.uploadFile(ana, home.id, 'CONTRATO aluguel.pdf', SAMPLE_FILES.pdf);
			await actions.uploadFile(ana, ana.rootFolderId, 'foto.png', SAMPLE_FILES.png);

			const page = await readPage(ana, `${API_PATHS.search}?q=${encodeURIComponent('contrat')}`);

			expect(page.items.map((item) => item.node.name)).toEqual(['Contratos', 'CONTRATO aluguel.pdf']);
			expect(page.items[1]?.location.name).toBe('Contratos');
		});

		it('finds a name holding every word typed, apart and in any order', async () => {
			await actions.createFolder(ana, ana.rootFolderId, 'Relatório anual de 2026');
			await actions.createFolder(ana, ana.rootFolderId, '2026 relatorio');
			await actions.createFolder(ana, ana.rootFolderId, 'Relatório anual de 2025');

			expect(await namesIn(ana, `${API_PATHS.search}?q=${encodeURIComponent('relatorio  2026')}`)).toEqual([
				'2026 relatorio',
				'Relatório anual de 2026',
			]);
		});

		it('finds a name typed without its accents, and one typed with accents it does not have', async () => {
			await actions.createFolder(ana, ana.rootFolderId, 'Finanças');
			await actions.createFolder(ana, ana.rootFolderId, 'Cafe');

			expect(await namesIn(ana, `${API_PATHS.search}?q=financas`)).toEqual(['Finanças']);
			expect(await namesIn(ana, `${API_PATHS.search}?q=${encodeURIComponent('café')}`)).toEqual(['Cafe']);
		});

		it('looks inside a folder with everything under it, or among the favorites, when asked', async () => {
			const bruno = await actions.signInPerson('bruno@example.com');
			const home = await actions.createFolder(ana, ana.rootFolderId, 'Casa');
			const bills = await actions.createFolder(ana, home.id, 'Contas');
			const inside = await actions.uploadFile(ana, bills.id, 'conta de luz.pdf', SAMPLE_FILES.pdf);

			await actions.uploadFile(ana, ana.rootFolderId, 'conta antiga.pdf', SAMPLE_FILES.pdf);
			await actions.send(ana, 'PUT', fillPath(API_PATHS.nodeStar, { nodeId: inside.id }));

			expect(await namesIn(ana, `${API_PATHS.search}?q=conta&scope=folder&folderId=${home.id}`)).toEqual(['Contas', 'conta de luz.pdf']);
			expect(await namesIn(ana, `${API_PATHS.search}?q=conta&scope=starred`)).toEqual(['conta de luz.pdf']);
			// Someone else's folder finds nothing, and a folder search names its folder.
			expect(await namesIn(bruno, `${API_PATHS.search}?q=conta&scope=folder&folderId=${home.id}`)).toEqual([]);
			expect((await actions.send(ana, 'GET', `${API_PATHS.search}?q=conta&scope=folder`)).statusCode).toBe(400);
		});

		it('narrows to a kind of item and to what changed since a date', async () => {
			const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');

			await actions.uploadFile(ana, trip.id, 'viagem.png', SAMPLE_FILES.png);
			await actions.uploadFile(ana, trip.id, 'viagem.txt', SAMPLE_FILES.text);
			await actions.uploadFile(ana, trip.id, 'viagem.csv', SAMPLE_FILES.text);

			const tomorrow = new Date(Date.now() + 24 * 3600 * 1000).toISOString();

			expect(await namesIn(ana, `${API_PATHS.search}?q=viagem&type=image`)).toEqual(['viagem.png']);
			expect(await namesIn(ana, `${API_PATHS.search}?q=viagem&type=folder`)).toEqual(['Viagem']);
			expect(await namesIn(ana, `${API_PATHS.search}?q=viagem&type=spreadsheet`)).toEqual(['viagem.csv']);
			expect(await namesIn(ana, `${API_PATHS.search}?q=viagem&type=document`)).toEqual(['viagem.txt']);
			expect(await namesIn(ana, `${API_PATHS.search}?q=viagem&modifiedSince=${encodeURIComponent(tomorrow)}`)).toEqual([]);
		});

		it('narrows to files of a size, leaving folders out', async () => {
			const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');

			await actions.uploadFile(ana, trip.id, 'viagem.txt', SAMPLE_FILES.text);

			expect(await namesIn(ana, `${API_PATHS.search}?q=viagem&size=small`)).toEqual(['viagem.txt']);
			expect(await namesIn(ana, `${API_PATHS.search}?q=viagem&size=medium`)).toEqual([]);
		});

		it('takes % and _ as typed, not as wildcards', async () => {
			await actions.createFolder(ana, ana.rootFolderId, 'desconto 50%');
			await actions.createFolder(ana, ana.rootFolderId, 'desconto 500');

			expect(await namesIn(ana, `${API_PATHS.search}?q=${encodeURIComponent('50%')}`)).toEqual(['desconto 50%']);
			expect(await namesIn(ana, `${API_PATHS.search}?q=${encodeURIComponent('_')}`)).toEqual([]);
		});

		it('never finds what belongs to someone else, and refuses an empty search', async () => {
			const bruno = await actions.signInPerson('bruno@example.com');

			await actions.createFolder(bruno, bruno.rootFolderId, 'Segredo');

			expect(await namesIn(ana, `${API_PATHS.search}?q=segredo`)).toEqual([]);
			expect((await actions.send(ana, 'GET', `${API_PATHS.search}?q=%20`)).statusCode).toBe(400);
		});
	});

	describe('activity of an item', () => {
		async function kindsOf(nodeId: string): Promise<ReadonlyArray<string>> {
			const response = await actions.send(ana, 'GET', fillPath(API_PATHS.nodeActivity, { nodeId }));

			return nodeActivitySchema.parse(response.json()).items.map((event) => event.kind);
		}

		it('tells what happened to it, newest first, with where it went', async () => {
			const home = await actions.createFolder(ana, ana.rootFolderId, 'Casa');
			const notes = await actions.createFolder(ana, ana.rootFolderId, 'Notas');

			await actions.send(ana, 'PATCH', fillPath(API_PATHS.node, { nodeId: notes.id }), { name: 'Anotações' });
			await actions.send(ana, 'PATCH', fillPath(API_PATHS.node, { nodeId: notes.id }), { parentId: home.id });

			const response = await actions.send(ana, 'GET', fillPath(API_PATHS.nodeActivity, { nodeId: notes.id }));
			const activity = nodeActivitySchema.parse(response.json());

			expect(activity.items.map((event) => event.kind)).toEqual(['moved', 'renamed', 'created']);
			expect(activity.items[0]?.folder).toEqual({ id: home.id, name: 'Casa', isRoot: false });
			expect(activity.items[1]?.name).toBe('Anotações');
		});

		it('answers 404 for an item of someone else', async () => {
			const bruno = await actions.signInPerson('bruno@example.com');
			const notes = await actions.createFolder(ana, ana.rootFolderId, 'Notas');

			expect((await actions.send(bruno, 'GET', fillPath(API_PATHS.nodeActivity, { nodeId: notes.id }))).statusCode).toBe(404);
		});

		it('keeps who opened a file: the owner viewing or downloading it, and someone through its link', async () => {
			const contract = await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', SAMPLE_FILES.pdf);
			const accessPath = fillPath(API_PATHS.fileAccess, { fileId: contract.id });

			expect((await actions.send(ana, 'POST', accessPath, { kind: 'viewed' })).statusCode).toBe(204);
			// Viewed again, and several times at once: still one line.
			await Promise.all(Array.from({ length: 5 }, () => actions.send(ana, 'POST', accessPath, { kind: 'viewed' })));
			await actions.send(ana, 'POST', accessPath, { kind: 'downloaded' });

			const created = await actions.send(ana, 'POST', fillPath(API_PATHS.fileShareLinks, { fileId: contract.id }), {
				expiresInSeconds: ONE_DAY_SECONDS,
			});
			const { link, token } = createdShareLinkSchema.parse(created.json());
			const opened = await testApp.app.inject({
				method: 'POST',
				url: fillPath(API_PATHS.publicShareAccess, { token }),
				headers: SAME_ORIGIN,
				payload: { password: null },
			});

			expect(opened.statusCode).toBe(200);
			// Opened again by the link at once: one line, as for the owner's own openings.
			await testApp.app.inject({
				method: 'POST',
				url: fillPath(API_PATHS.publicShareAccess, { token }),
				headers: SAME_ORIGIN,
				payload: { password: null },
			});
			await actions.send(ana, 'POST', fillPath(API_PATHS.shareLinkRevoke, { linkId: link.id }));

			const response = await actions.send(ana, 'GET', fillPath(API_PATHS.nodeActivity, { nodeId: contract.id }));

			expect(nodeActivitySchema.parse(response.json()).items.map((event) => event.kind)).toEqual([
				'unshared',
				'link_opened',
				'shared',
				'downloaded',
				'viewed',
				'created',
			]);
		});

		it('keeps a file sent to the trash and brought back', async () => {
			const notes = await actions.createFolder(ana, ana.rootFolderId, 'Notas');
			const trashed = await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: notes.id }));

			const { batchId } = trashedNodeResponseSchema.parse(trashed.json());

			await actions.send(ana, 'POST', API_PATHS.trashRestore, { items: [{ batchId }] });

			const response = await actions.send(ana, 'GET', fillPath(API_PATHS.nodeActivity, { nodeId: notes.id }));

			expect(nodeActivitySchema.parse(response.json()).items.map((event) => event.kind)).toEqual(['restored', 'trashed', 'created']);
		});

		it('keeps a line for each of many items moved, sent to the trash and brought back at once', async () => {
			const home = await actions.createFolder(ana, ana.rootFolderId, 'Casa');
			const recipes = await actions.createFolder(ana, ana.rootFolderId, 'Receitas');
			const contract = await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', SAMPLE_FILES.pdf);
			const alreadyThere = await actions.createFolder(ana, home.id, 'Já aqui');
			const move = { nodeIds: [recipes.id, contract.id, alreadyThere.id], parentId: home.id };

			expect((await actions.send(ana, 'POST', API_PATHS.nodesMove, move)).statusCode).toBe(200);

			const trashed = await actions.send(ana, 'POST', API_PATHS.nodesTrash, { nodeIds: [recipes.id, contract.id] });
			const [recipesBatch, contractBatch] = trashedNodesResponseSchema.parse(trashed.json()).batchIds;
			// A new file takes the name: the contract comes back over it, and the new one goes to the trash.
			const newer = await actions.uploadFile(ana, home.id, 'contrato.pdf', SAMPLE_FILES.pdf);
			const restore = { items: [{ batchId: recipesBatch }, { batchId: contractBatch, resolution: 'overwrite' }] };

			expect((await actions.send(ana, 'POST', API_PATHS.trashRestore, restore)).statusCode).toBe(200);
			expect(await kindsOf(recipes.id)).toEqual(['restored', 'trashed', 'moved', 'created']);
			expect(await kindsOf(contract.id)).toEqual(['restored', 'trashed', 'moved', 'created']);
			expect(await kindsOf(alreadyThere.id)).toEqual(['created']);
			// In the trash, the new file has no activity to open: its history is read from the table.
			const newerEvents = await testApp.database.pool.query('select kind from node_events where node_id = $1 order by created_at desc', [newer.id]);

			expect(newerEvents.rows.map((row: { kind: string }) => row.kind)).toEqual(['trashed', 'created']);
		});

		it('records a view only of the person’s own file, and only a view or a download', async () => {
			const bruno = await actions.signInPerson('bruno@example.com');
			const contract = await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', SAMPLE_FILES.pdf);
			const accessPath = fillPath(API_PATHS.fileAccess, { fileId: contract.id });

			expect((await actions.send(bruno, 'POST', accessPath, { kind: 'viewed' })).statusCode).toBe(404);
			expect((await actions.send(ana, 'POST', accessPath, { kind: 'shared' })).statusCode).toBe(400);
		});
	});

	describe('activity of the drive', () => {
		it('keeps to a folder with everything under it, or to one item, and finds nothing in someone else’s', async () => {
			const bruno = await actions.signInPerson('bruno@example.com');
			const home = await actions.createFolder(ana, ana.rootFolderId, 'Casa');
			const kitchen = await actions.createFolder(ana, home.id, 'Cozinha');
			const recipe = await actions.uploadFile(ana, kitchen.id, 'receita.txt', SAMPLE_FILES.text);

			await actions.uploadFile(ana, ana.rootFolderId, 'fora.pdf', SAMPLE_FILES.pdf);
			await actions.send(ana, 'PATCH', fillPath(API_PATHS.node, { nodeId: recipe.id }), { name: 'receita de bolo.txt' });

			async function namesIn(query: string, person: Person = ana): Promise<ReadonlyArray<string>> {
				const response = await actions.send(person, 'GET', `${API_PATHS.activity}?${query}`);

				return driveActivityPageSchema.parse(response.json()).items.map((entry) => `${entry.event.kind}:${entry.item.node.name}`);
			}

			expect(await namesIn(`folderId=${home.id}`)).toEqual([
				'renamed:receita de bolo.txt',
				'created:receita de bolo.txt',
				'created:Cozinha',
				'created:Casa',
			]);
			expect(await namesIn(`nodeId=${recipe.id}`)).toEqual(['renamed:receita de bolo.txt', 'created:receita de bolo.txt']);
			expect(await namesIn(`folderId=${home.id}&kind=renamed`)).toEqual(['renamed:receita de bolo.txt']);
			expect(await namesIn(`folderId=${home.id}`, bruno)).toEqual([]);
			expect(await namesIn(`nodeId=${recipe.id}`, bruno)).toEqual([]);
			expect((await actions.send(ana, 'GET', `${API_PATHS.activity}?folderId=${home.id}&nodeId=${recipe.id}`)).statusCode).toBe(400);
		});

		it('tells what happened across folders, newest first, a page at a time, with each item as it is now', async () => {
			const home = await actions.createFolder(ana, ana.rootFolderId, 'Casa');
			const contract = await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', SAMPLE_FILES.pdf);

			await actions.send(ana, 'PATCH', fillPath(API_PATHS.node, { nodeId: contract.id }), { parentId: home.id });

			const firstPage = driveActivityPageSchema.parse((await actions.send(ana, 'GET', `${API_PATHS.activity}?limit=2`)).json());

			expect(firstPage.items.map((entry) => [entry.event.kind, entry.item.node.name])).toEqual([
				['moved', 'contrato.pdf'],
				['created', 'contrato.pdf'],
			]);
			expect(firstPage.items[0]?.event.folder).toEqual({ id: home.id, name: 'Casa', isRoot: false });
			expect(firstPage.items[0]?.item.location).toEqual({ id: home.id, name: 'Casa', isRoot: false });

			const secondPage = driveActivityPageSchema.parse(
				(await actions.send(ana, 'GET', `${API_PATHS.activity}?limit=2&cursor=${firstPage.nextCursor ?? ''}`)).json(),
			);

			expect(secondPage.items.map((entry) => [entry.event.kind, entry.item.node.name])).toEqual([['created', 'Casa']]);
			expect(secondPage.nextCursor).toBeNull();
		});

		it('leaves out items in the trash and what belongs to someone else, and refuses a cursor it did not make', async () => {
			const bruno = await actions.signInPerson('bruno@example.com');
			const trashed = await actions.createFolder(ana, ana.rootFolderId, 'Lixo');

			await actions.createFolder(bruno, bruno.rootFolderId, 'Dele');
			await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: trashed.id }));

			const page = driveActivityPageSchema.parse((await actions.send(ana, 'GET', API_PATHS.activity)).json());

			expect(page.items).toEqual([]);
			expect((await actions.send(ana, 'GET', `${API_PATHS.activity}?cursor=abc`)).statusCode).toBe(400);
		});

		it('narrows to a group of events (changes, openings, links) or to a single kind', async () => {
			const contract = await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', SAMPLE_FILES.pdf);

			await actions.send(ana, 'POST', fillPath(API_PATHS.fileAccess, { fileId: contract.id }), { kind: 'viewed' });
			await actions.send(ana, 'POST', fillPath(API_PATHS.fileShareLinks, { fileId: contract.id }), { expiresInSeconds: ONE_DAY_SECONDS });

			async function kindsOf(kind: string): Promise<ReadonlyArray<string>> {
				const response = await actions.send(ana, 'GET', `${API_PATHS.activity}?kind=${kind}`);

				return driveActivityPageSchema.parse(response.json()).items.map((entry) => entry.event.kind);
			}

			expect(await kindsOf('changes')).toEqual(['created']);
			expect(await kindsOf('access')).toEqual(['viewed']);
			expect(await kindsOf('sharing')).toEqual(['shared']);
			// Or to a single kind, inside a group or alone.
			expect(await kindsOf('viewed')).toEqual(['viewed']);
			expect(await kindsOf('trashed')).toEqual([]);
			expect((await actions.send(ana, 'GET', `${API_PATHS.activity}?kind=everything`)).statusCode).toBe(400);
		});
	});

	describe('storage', () => {
		async function readStorage(person: Person): Promise<StorageInsights> {
			const response = await actions.send(person, 'GET', API_PATHS.storageInsights);

			expect(response.statusCode).toBe(200);

			return storageInsightsSchema.parse(response.json());
		}

		function namesOf(items: StorageInsights['largest']): ReadonlyArray<string> {
			return items.map((item) => item.node.name);
		}

		it('lists the largest files and the space under each folder at the root, subfolders included', async () => {
			const work = await actions.createFolder(ana, ana.rootFolderId, 'Trabalho');
			const reports = await actions.createFolder(ana, work.id, 'Relatórios');

			await actions.createFolder(ana, ana.rootFolderId, 'Vazia');
			await actions.uploadFile(ana, reports.id, 'relatorio.pdf', SAMPLE_FILES.pdf);
			await actions.uploadFile(ana, work.id, 'foto.png', SAMPLE_FILES.png);
			await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', SAMPLE_FILES.text);

			const storage = await readStorage(ana);

			expect(namesOf(storage.largest)).toEqual(['relatorio.pdf', 'foto.png', 'notas.txt']);
			expect(storage.largest[0]?.location).toEqual({ id: reports.id, name: 'Relatórios', isRoot: false });
			expect(storage.byFolder).toEqual([
				{ folder: { id: work.id, name: 'Trabalho', isRoot: false }, bytes: SAMPLE_FILES.pdf.byteLength + SAMPLE_FILES.png.byteLength },
				{ folder: null, bytes: SAMPLE_FILES.text.byteLength },
			]);
		});

		it('groups files with the same name and size, ignoring case, and leaves a lone file out', async () => {
			const backup = await actions.createFolder(ana, ana.rootFolderId, 'Backup');

			await actions.uploadFile(ana, ana.rootFolderId, 'Contrato.pdf', SAMPLE_FILES.pdf);
			await actions.uploadFile(ana, backup.id, 'contrato.pdf', SAMPLE_FILES.pdf);
			await actions.uploadFile(ana, backup.id, 'notas.txt', SAMPLE_FILES.text);
			await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', new TextEncoder().encode('Outra lista, outro tamanho\n'));

			const storage = await readStorage(ana);

			expect(storage.duplicates.map((group) => namesOf(group.items).toSorted())).toEqual([['Contrato.pdf', 'contrato.pdf']]);
		});

		// Rounds until every file is read, as the worker's timer would.
		async function indexAll(): Promise<void> {
			const workerDependencies = {
				pool: testApp.database.pool,
				storage: testApp.storage.storage,
				contentSigner: testApp.storage.signer,
				failureLog: QUIET_FAILURE_LOG,
			};
			const tasks = buildWorkerTasks(workerDependencies);
			let round = await tasks.indexUnreadContents();

			while (round.indexed > 0) {
				expect(round.failures).toEqual([]);
				round = await tasks.indexUnreadContents();
			}
		}

		it('groups the files the worker read by their content, whatever their names, once it read them', async () => {
			const photo = jpegTakenAt('2026:10:01 09:30:00');
			const backup = await actions.createFolder(ana, ana.rootFolderId, 'Backup');

			await actions.uploadFile(ana, ana.rootFolderId, 'praia.jpg', photo);
			await actions.uploadFile(ana, backup.id, 'IMG_0042.jpg', photo);
			await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', new TextEncoder().encode('pão e café'));
			await actions.uploadFile(ana, backup.id, 'notas.txt', new TextEncoder().encode('pão e chás'));
			await indexAll();

			const storage = await readStorage(ana);

			expect(storage.duplicates.map((group) => namesOf(group.items).toSorted())).toEqual([['IMG_0042.jpg', 'praia.jpg']]);
			expect(storage.totals).toMatchObject({ copiesBytes: photo.byteLength, copiesFiles: 1 });
		});

		it('lists the files unchanged for a long while', async () => {
			const old = await actions.uploadFile(ana, ana.rootFolderId, 'antigo.pdf', SAMPLE_FILES.pdf);

			await actions.uploadFile(ana, ana.rootFolderId, 'novo.txt', SAMPLE_FILES.text);
			await testApp.database.pool.query(`update nodes set updated_at = now() - interval '200 days' where id = $1`, [old.id]);

			const storage = await readStorage(ana);

			expect(namesOf(storage.stale)).toEqual(['antigo.pdf']);
			expect(storage.totals).toMatchObject({ staleBytes: SAMPLE_FILES.pdf.byteLength, staleFiles: 1 });
		});

		it('lists the files whose current content could not be read', async () => {
			const scanned = await actions.uploadFile(ana, ana.rootFolderId, 'escaneado.pdf', SAMPLE_FILES.pdf);
			const fixed = await actions.uploadFile(ana, ana.rootFolderId, 'corrigido.pdf', SAMPLE_FILES.pdf);
			const markUnreadable = `insert into file_contents (node_id, owner_id, storage_key, status)
				select id, owner_id, storage_key, 'unreadable' from nodes where id = $1`;

			await testApp.database.pool.query(markUnreadable, [scanned.id]);
			await testApp.database.pool.query(markUnreadable, [fixed.id]);
			// A new version since: what was said of the old content says nothing of this one.
			await testApp.database.pool.query('update file_contents set storage_key = gen_random_uuid() where node_id = $1', [fixed.id]);

			expect(namesOf((await readStorage(ana)).unreadable)).toEqual(['escaneado.pdf']);
		});

		it('totals what the extra copies take over the whole drive, every copy but one in each group', async () => {
			const backup = await actions.createFolder(ana, ana.rootFolderId, 'Backup');
			const archive = await actions.createFolder(ana, ana.rootFolderId, 'Arquivo');

			await actions.uploadFile(ana, ana.rootFolderId, 'Contrato.pdf', SAMPLE_FILES.pdf);
			await actions.uploadFile(ana, backup.id, 'contrato.pdf', SAMPLE_FILES.pdf);
			await actions.uploadFile(ana, archive.id, 'CONTRATO.pdf', SAMPLE_FILES.pdf);
			await actions.uploadFile(ana, backup.id, 'notas.txt', SAMPLE_FILES.text);

			const storage = await readStorage(ana);

			expect(storage.totals).toMatchObject({ copiesBytes: 2 * SAMPLE_FILES.pdf.byteLength, copiesFiles: 2 });
		});

		it('leaves out the trash and what belongs to someone else', async () => {
			const bruno = await actions.signInPerson('bruno@example.com');
			const trashed = await actions.uploadFile(ana, ana.rootFolderId, 'lixo.pdf', SAMPLE_FILES.pdf);

			await actions.uploadFile(bruno, bruno.rootFolderId, 'dele.pdf', SAMPLE_FILES.pdf);
			await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: trashed.id }));

			const storage = await readStorage(ana);

			expect(storage).toEqual({
				largest: [],
				stale: [],
				unreadable: [],
				duplicates: [],
				byFolder: [],
				totals: { copiesBytes: 0, copiesFiles: 0, staleBytes: 0, staleFiles: 0 },
			});
		});
	});

	describe('a kind of item in the views', () => {
		async function readCounts(person: Person, url: string): Promise<ItemTypeCounts['counts']> {
			const response = await actions.send(person, 'GET', url);

			expect(response.statusCode).toBe(200);

			return itemTypeCountsSchema.parse(response.json()).counts;
		}

		function noneOfAnyType(): ItemTypeCounts['counts'] {
			return { folder: 0, image: 0, video: 0, document: 0, spreadsheet: 0, presentation: 0, archive: 0 };
		}

		it('narrows the favorites to a kind and counts each kind over the whole view, leaving out someone else’s', async () => {
			const bruno = await actions.signInPerson('bruno@example.com');
			const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');
			const photo = await actions.uploadFile(ana, trip.id, 'praia.png', SAMPLE_FILES.png);
			const notes = await actions.uploadFile(ana, trip.id, 'roteiro.txt', SAMPLE_FILES.text);
			const his = await actions.uploadFile(bruno, bruno.rootFolderId, 'dele.png', SAMPLE_FILES.png);

			await Promise.all([star(ana, trip.id), star(ana, photo.id), star(ana, notes.id), star(bruno, his.id)]);

			expect(await namesIn(ana, `${API_PATHS.starred}?type=image`)).toEqual(['praia.png']);
			expect(await namesIn(ana, `${API_PATHS.starred}?type=folder`)).toEqual(['Viagem']);
			expect(await readCounts(ana, API_PATHS.starredTypes)).toEqual({ ...noneOfAnyType(), folder: 1, image: 1, document: 1 });
		});

		it('narrows the recent files and the shared files to a kind, with their counts', async () => {
			const photo = await actions.uploadFile(ana, ana.rootFolderId, 'praia.png', SAMPLE_FILES.png);

			await actions.uploadFile(ana, ana.rootFolderId, 'roteiro.txt', SAMPLE_FILES.text);
			await actions.send(ana, 'POST', fillPath(API_PATHS.fileShareLinks, { fileId: photo.id }), { expiresInSeconds: ONE_DAY_SECONDS });

			expect(await namesIn(ana, `${API_PATHS.recent}?type=document`)).toEqual(['roteiro.txt']);
			expect(await namesIn(ana, `${API_PATHS.shared}?type=document`)).toEqual([]);
			expect(await namesIn(ana, `${API_PATHS.shared}?type=image`)).toEqual(['praia.png']);
			expect(await readCounts(ana, API_PATHS.recentTypes)).toEqual({ ...noneOfAnyType(), image: 1, document: 1 });
			expect(await readCounts(ana, API_PATHS.sharedTypes)).toEqual({ ...noneOfAnyType(), image: 1 });
		});

		it('refuses a kind it does not know', async () => {
			expect((await actions.send(ana, 'GET', `${API_PATHS.recent}?type=other`)).statusCode).toBe(400);
		});
	});
});
