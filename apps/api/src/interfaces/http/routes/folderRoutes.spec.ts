import type { LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	errorResponseSchema,
	fillPath,
	folderPathSchema,
	folderSchema,
	MAX_ITEMS_PER_USER,
	meResponseSchema,
	nodePageSchema,
	type FolderDto,
} from '@archeion/shared';

import { createApiActions, type ApiActions } from '../../../test/apiActions';
import { buildTestApp, SAME_ORIGIN, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';

type Person = {
	readonly id: string;
	readonly cookie: string;
	readonly rootFolderId: string;
};

describe('folders', () => {
	let testApp: TestApp;
	let ana: Person;

	beforeEach(async () => {
		testApp = await buildTestApp();
		ana = await signInPerson('ana@example.com');
	});

	afterEach(async () => {
		await testApp.close();
	});

	async function signInPerson(email: string): Promise<Person> {
		const cookie = await testApp.signIn(email);
		const me = await testApp.app.inject({ method: 'GET', url: API_PATHS.me, headers: { cookie } });

		const { id, rootFolderId } = meResponseSchema.parse(me.json());

		return { id, cookie, rootFolderId };
	}

	function postFolder(person: Person, parentId: string, name: string): Promise<LightMyRequestResponse> {
		const headers = { ...SAME_ORIGIN, cookie: person.cookie };

		return testApp.app.inject({ method: 'POST', url: API_PATHS.folders, headers, payload: { parentId, name } });
	}

	async function createFolder(person: Person, parentId: string, name: string): Promise<FolderDto> {
		const response = await postFolder(person, parentId, name);

		expect(response.statusCode).toBe(201);

		return folderSchema.parse(response.json());
	}

	function patchNode(person: Person, nodeId: string, payload: Record<string, string>): Promise<LightMyRequestResponse> {
		const headers = { ...SAME_ORIGIN, cookie: person.cookie };

		return testApp.app.inject({ method: 'PATCH', url: fillPath(API_PATHS.node, { nodeId }), headers, payload });
	}

	function getChildren(
		person: Person,
		folderId: string,
		query: Record<string, string> = {},
	): Promise<LightMyRequestResponse> {
		const url = fillPath(API_PATHS.folderChildren, { folderId });

		return testApp.app.inject({ method: 'GET', url, query, headers: { cookie: person.cookie } });
	}

	function getPath(person: Person, folderId: string): Promise<LightMyRequestResponse> {
		return testApp.app.inject({
			method: 'GET',
			url: fillPath(API_PATHS.folderPath, { folderId }),
			headers: { cookie: person.cookie },
		});
	}

	function errorCodeOf(response: LightMyRequestResponse): string {
		return errorResponseSchema.parse(response.json()).error.code;
	}

	it('creates a folder with its name trimmed and in NFC', async () => {
		const folder = await createFolder(ana, ana.rootFolderId, '  Relatórios  ');

		expect(folder).toMatchObject({ parentId: ana.rootFolderId, name: 'Relatórios' });
	});

	it('refuses a second folder with the same name, whatever the case or the accent encoding', async () => {
		await createFolder(ana, ana.rootFolderId, 'Relatórios');

		const sameCase = await postFolder(ana, ana.rootFolderId, 'relatórios');
		const decomposed = await postFolder(ana, ana.rootFolderId, 'Relatórios');

		expect(sameCase.statusCode).toBe(409);
		expect(errorCodeOf(sameCase)).toBe('name_conflict');
		expect(decomposed.statusCode).toBe(409);
	});

	it('allows the same name in two different folders', async () => {
		const work = await createFolder(ana, ana.rootFolderId, 'Trabalho');
		const home = await createFolder(ana, ana.rootFolderId, 'Casa');

		await createFolder(ana, work.id, 'Contas');
		await createFolder(ana, home.id, 'Contas');
	});

	it.each(['a/b', 'a\\b', '..', '', '   ', 'x'.repeat(256)])('rejects the name %j', async (name) => {
		const response = await postFolder(ana, ana.rootFolderId, name);

		expect(response.statusCode).toBe(400);
		expect(errorCodeOf(response)).toBe('validation_failed');
	});

	it('lists the children in name order, page by page, without repeating or skipping one', async () => {
		const names = ['delta', 'Alfa', 'eco', 'Charlie', 'bravo', 'golf', 'Foxtrot'];

		for (const name of names) {
			await createFolder(ana, ana.rootFolderId, name);
		}

		const listed: string[] = [];
		let cursor: string | null = null;

		do {
			const query: Record<string, string> = cursor === null ? { limit: '3' } : { limit: '3', cursor };
			const page = nodePageSchema.parse((await getChildren(ana, ana.rootFolderId, query)).json());

			listed.push(...page.items.map((item) => item.name));
			cursor = page.nextCursor;
		} while (cursor !== null);

		expect(listed).toEqual(['Alfa', 'bravo', 'Charlie', 'delta', 'eco', 'Foxtrot', 'golf']);
	});

	it('tells how many items each listed folder holds itself, the trashed ones not counted', async () => {
		const work = await createFolder(ana, ana.rootFolderId, 'Trabalho');
		const empty = await createFolder(ana, ana.rootFolderId, 'Vazia');
		const bills = await createFolder(ana, work.id, 'Contas');
		const old = await createFolder(ana, work.id, 'Antigo');

		await createFolder(ana, bills.id, 'Dentro de Contas');
		await createApiActions(testApp).send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: old.id }));

		const page = nodePageSchema.parse((await getChildren(ana, ana.rootFolderId, {})).json());

		expect(page.childCounts).toEqual({ [work.id]: 1, [empty.id]: 0 });
	});

	describe('in another order', () => {
		let actions: ApiActions;

		// Two folders and three files of different sizes, uploaded one after the other.
		beforeEach(async () => {
			actions = createApiActions(testApp);
			await createFolder(ana, ana.rootFolderId, 'Zulu');
			await createFolder(ana, ana.rootFolderId, 'alfa');
			await actions.uploadFile(ana, ana.rootFolderId, 'pequeno.txt', SAMPLE_FILES.text);
			await actions.uploadFile(ana, ana.rootFolderId, 'grande.zip', SAMPLE_FILES.zip);
			await actions.uploadFile(ana, ana.rootFolderId, 'medio.pdf', SAMPLE_FILES.pdf);
		});

		async function listAll(query: Record<string, string>): Promise<ReadonlyArray<string>> {
			const listed: string[] = [];
			let cursor: string | null = null;

			do {
				const pageQuery: Record<string, string> =
					cursor === null ? { ...query, limit: '2' } : { ...query, limit: '2', cursor };
				const page = nodePageSchema.parse((await getChildren(ana, ana.rootFolderId, pageQuery)).json());

				listed.push(...page.items.map((item) => item.name));
				cursor = page.nextCursor;
			} while (cursor !== null);

			return listed;
		}

		it('keeps folders first and sorts the files by size, page by page', async () => {
			const bySize = [SAMPLE_FILES.text, SAMPLE_FILES.zip, SAMPLE_FILES.pdf].map((bytes) => bytes.byteLength);

			expect(new Set(bySize).size).toBe(bySize.length);
			// Folders have no size: they tie, and the name breaks the tie in the same direction.
			expect(await listAll({ sort: 'size', direction: 'desc' })).toEqual(['Zulu', 'alfa', ...namesBySizeDescending()]);
		});

		it('sorts by last change, newest first, and by name backwards', async () => {
			expect(await listAll({ sort: 'modified', direction: 'desc' })).toEqual([
				'alfa',
				'Zulu',
				'medio.pdf',
				'grande.zip',
				'pequeno.txt',
			]);
			expect(await listAll({ sort: 'name', direction: 'desc' })).toEqual([
				'Zulu',
				'alfa',
				'pequeno.txt',
				'medio.pdf',
				'grande.zip',
			]);
		});

		it('narrows the listing to part of the name and to a kind of item', async () => {
			await createFolder(ana, ana.rootFolderId, 'Notas antigas');
			await actions.uploadFile(ana, ana.rootFolderId, 'nota.pdf', SAMPLE_FILES.pdf);
			await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', SAMPLE_FILES.text);
			await actions.uploadFile(ana, ana.rootFolderId, 'foto.png', SAMPLE_FILES.png);

			async function names(query: Record<string, string>): Promise<ReadonlyArray<string>> {
				return nodePageSchema
					.parse((await getChildren(ana, ana.rootFolderId, query)).json())
					.items.map((item) => item.name);
			}

			expect(await names({ q: 'NOTA' })).toEqual(['Notas antigas', 'nota.pdf', 'notas.txt']);
			expect(await names({ type: 'image' })).toEqual(['foto.png']);
			expect(await names({ q: 'nota', type: 'document' })).toEqual(['nota.pdf', 'notas.txt']);
			expect(await names({ q: 'nota', type: 'folder' })).toEqual(['Notas antigas']);
		});

		it('refuses a cursor made for another order', async () => {
			const firstPage = nodePageSchema.parse(
				(await getChildren(ana, ana.rootFolderId, { sort: 'size', direction: 'desc', limit: '2' })).json(),
			);
			const response = await getChildren(ana, ana.rootFolderId, {
				sort: 'name',
				limit: '2',
				cursor: firstPage.nextCursor ?? '',
			});

			expect(response.statusCode).toBe(400);
			expect(errorCodeOf(response)).toBe('invalid_cursor');
		});

		function namesBySizeDescending(): ReadonlyArray<string> {
			const files = [
				['pequeno.txt', SAMPLE_FILES.text.byteLength],
				['grande.zip', SAMPLE_FILES.zip.byteLength],
				['medio.pdf', SAMPLE_FILES.pdf.byteLength],
			] as const;

			return files.toSorted((left, right) => right[1] - left[1]).map(([name]) => name);
		}
	});

	it.each([
		['a cursor it did not issue', { cursor: 'bm90LWEtY3Vyc29y' }, 'invalid_cursor'],
		['a page size over the maximum', { limit: '101' }, 'validation_failed'],
	])('rejects %s', async (_case, query, code) => {
		const response = await getChildren(ana, ana.rootFolderId, query);

		expect(response.statusCode).toBe(400);
		expect(errorCodeOf(response)).toBe(code);
	});

	it('paints a folder, takes the color off, and refuses an unknown color or the root', async () => {
		const work = await createFolder(ana, ana.rootFolderId, 'Trabalho');
		const headers = { ...SAME_ORIGIN, cookie: ana.cookie };
		const paint = (folderId: string, color: string | null): Promise<LightMyRequestResponse> =>
			testApp.app.inject({
				method: 'PUT',
				url: fillPath(API_PATHS.folderColor, { folderId }),
				headers,
				payload: { color },
			});

		expect(folderSchema.parse((await paint(work.id, 'teal')).json()).color).toBe('teal');
		expect(nodePageSchema.parse((await getChildren(ana, ana.rootFolderId)).json()).items[0]).toMatchObject({
			color: 'teal',
		});
		expect(folderSchema.parse((await paint(work.id, null)).json()).color).toBeNull();
		expect((await paint(work.id, 'gold')).statusCode).toBe(400);
		expect((await paint(ana.rootFolderId, 'red')).statusCode).toBe(404);
	});

	it('returns the path from the root down to the folder', async () => {
		const work = await createFolder(ana, ana.rootFolderId, 'Trabalho');
		const reports = await createFolder(ana, work.id, 'Relatórios');
		const path = folderPathSchema.parse((await getPath(ana, reports.id)).json());

		expect(path.items.map((item) => item.id)).toEqual([ana.rootFolderId, work.id, reports.id]);
	});

	it('renames a folder and moves it, in one request or two', async () => {
		const work = await createFolder(ana, ana.rootFolderId, 'Trabalho');
		const draft = await createFolder(ana, ana.rootFolderId, 'Rascunho');
		const renamed = folderSchema.parse((await patchNode(ana, draft.id, { name: 'Propostas' })).json());
		const moved = folderSchema.parse(
			(await patchNode(ana, draft.id, { parentId: work.id, name: 'Propostas 2026' })).json(),
		);

		expect(renamed).toMatchObject({ name: 'Propostas', parentId: ana.rootFolderId });
		expect(moved).toMatchObject({ name: 'Propostas 2026', parentId: work.id });
	});

	it('refuses a rename or a move that clashes with a name in the destination', async () => {
		const work = await createFolder(ana, ana.rootFolderId, 'Trabalho');
		const loose = await createFolder(ana, ana.rootFolderId, 'Contas');

		await createFolder(ana, work.id, 'contas');

		const move = await patchNode(ana, loose.id, { parentId: work.id });
		const rename = await patchNode(ana, loose.id, { name: 'TRABALHO' });

		expect(errorCodeOf(move)).toBe('name_conflict');
		expect(errorCodeOf(rename)).toBe('name_conflict');
	});

	it('refuses to move a folder into itself or into one of its subfolders', async () => {
		const work = await createFolder(ana, ana.rootFolderId, 'Trabalho');
		const reports = await createFolder(ana, work.id, 'Relatórios');
		const deep = await createFolder(ana, reports.id, '2026');

		for (const destination of [work.id, reports.id, deep.id]) {
			const response = await patchNode(ana, work.id, { parentId: destination });

			expect(response.statusCode).toBe(409);
			expect(errorCodeOf(response)).toBe('invalid_move');
		}
	});

	it('refuses to rename or move the root folder', async () => {
		const work = await createFolder(ana, ana.rootFolderId, 'Trabalho');
		const rename = await patchNode(ana, ana.rootFolderId, { name: 'Raiz' });
		const move = await patchNode(ana, ana.rootFolderId, { parentId: work.id });

		expect(errorCodeOf(rename)).toBe('root_folder_immutable');
		expect(errorCodeOf(move)).toBe('root_folder_immutable');
	});

	it('keeps the tree free of cycles when two crossed moves arrive at the same time', async () => {
		const first = await createFolder(ana, ana.rootFolderId, 'Primeira');
		const second = await createFolder(ana, ana.rootFolderId, 'Segunda');
		const responses = await Promise.all([
			patchNode(ana, first.id, { parentId: second.id }),
			patchNode(ana, second.id, { parentId: first.id }),
		]);
		const statusCodes = responses.map((response) => response.statusCode).toSorted((first, second) => first - second);

		expect(statusCodes).toEqual([200, 409]);
	});

	it('rejects an update with nothing to change', async () => {
		const work = await createFolder(ana, ana.rootFolderId, 'Trabalho');

		expect((await patchNode(ana, work.id, {})).statusCode).toBe(400);
	});

	it('needs a session', async () => {
		const response = await testApp.app.inject({
			method: 'GET',
			url: fillPath(API_PATHS.folderChildren, { folderId: ana.rootFolderId }),
		});

		expect(response.statusCode).toBe(401);
	});

	describe('item limit', () => {
		async function setItemCount(person: Person, itemCount: number): Promise<void> {
			await testApp.database.pool.query('update users set item_count = $1 where id = $2', [itemCount, person.id]);
		}

		async function readItemCount(person: Person): Promise<number> {
			const result = await testApp.database.pool.query('select item_count from users where id = $1', [person.id]);

			return Number(result.rows[0]?.item_count);
		}

		it('counts every new folder, but not the root', async () => {
			await createFolder(ana, ana.rootFolderId, 'Trabalho');

			expect(await readItemCount(ana)).toBe(1);
		});

		it('refuses a new folder once the account has the maximum number of items', async () => {
			await setItemCount(ana, MAX_ITEMS_PER_USER - 1);
			await createFolder(ana, ana.rootFolderId, 'A última');

			const response = await postFolder(ana, ana.rootFolderId, 'Uma a mais');

			expect(response.statusCode).toBe(409);
			expect(errorCodeOf(response)).toBe('item_limit_reached');
			expect(await readItemCount(ana)).toBe(MAX_ITEMS_PER_USER);
		});

		it('gives the slot back when the parent folder is in the trash', async () => {
			const old = await createFolder(ana, ana.rootFolderId, 'Antiga');

			await createApiActions(testApp).send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: old.id }));

			expect((await postFolder(ana, old.id, 'Dentro')).statusCode).toBe(404);
			expect(await readItemCount(ana)).toBe(1);
		});

		it('gives the slot back when the name conflicts', async () => {
			await createFolder(ana, ana.rootFolderId, 'Trabalho');
			await postFolder(ana, ana.rootFolderId, 'trabalho');

			expect(await readItemCount(ana)).toBe(1);
		});

		it('lets only one of two folders through the last free slot', async () => {
			await setItemCount(ana, MAX_ITEMS_PER_USER - 1);

			const responses = await Promise.all([
				postFolder(ana, ana.rootFolderId, 'Primeira'),
				postFolder(ana, ana.rootFolderId, 'Segunda'),
			]);
			const statusCodes = responses.map((response) => response.statusCode).toSorted((first, second) => first - second);

			expect(statusCodes).toEqual([201, 409]);
			expect(await readItemCount(ana)).toBe(MAX_ITEMS_PER_USER);
		});

		it('does not count a move', async () => {
			const work = await createFolder(ana, ana.rootFolderId, 'Trabalho');
			const loose = await createFolder(ana, ana.rootFolderId, 'Solta');

			await patchNode(ana, loose.id, { parentId: work.id });

			expect(await readItemCount(ana)).toBe(2);
		});
	});

	describe('for another person', () => {
		let bruno: Person;
		let anaFolder: FolderDto;

		beforeEach(async () => {
			bruno = await signInPerson('bruno@example.com');
			anaFolder = await createFolder(ana, ana.rootFolderId, 'Particular');
		});

		it('answers 404 to every request about a folder that is not theirs', async () => {
			const responses = [
				await getChildren(bruno, anaFolder.id),
				await getPath(bruno, anaFolder.id),
				await postFolder(bruno, anaFolder.id, 'Intruso'),
				await patchNode(bruno, anaFolder.id, { name: 'Meu agora' }),
				await patchNode(bruno, anaFolder.id, { parentId: bruno.rootFolderId }),
			];

			for (const response of responses) {
				expect(response.statusCode).toBe(404);
				expect(errorCodeOf(response)).toBe('not_found');
			}
		});

		it('cannot move their own folder into a folder that is not theirs', async () => {
			const brunoFolder = await createFolder(bruno, bruno.rootFolderId, 'Meu');
			const response = await patchNode(bruno, brunoFolder.id, { parentId: anaFolder.id });

			expect(response.statusCode).toBe(404);
		});
	});
});
