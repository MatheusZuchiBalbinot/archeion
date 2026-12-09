import type { LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	createdShareLinkSchema,
	downloadLinkSchema,
	errorResponseSchema,
	fillPath,
	itemTypeCountsSchema,
	restoreConflictDetailsSchema,
	restoreResponseSchema,
	trashedNodeResponseSchema,
	trashedNodesResponseSchema,
	trashPageSchema,
	type RestoreResolution,
} from '@archeion/shared';

import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';

type RestoreItem = { readonly batchId: string; readonly resolution?: RestoreResolution };

const ONE_DAY_SECONDS = 86_400;

describe('trash', () => {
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

	async function trashNode(person: Person, nodeId: string): Promise<string> {
		const response = await actions.send(person, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId }));

		expect(response.statusCode).toBe(200);

		return trashedNodeResponseSchema.parse(response.json()).batchId;
	}

	function restore(person: Person, items: ReadonlyArray<RestoreItem>): Promise<LightMyRequestResponse> {
		return actions.send(person, 'POST', API_PATHS.trashRestore, { items });
	}

	async function listTrash(person: Person, query = ''): Promise<ReturnType<typeof trashPageSchema.parse>> {
		const response = await actions.send(person, 'GET', `${API_PATHS.trash}${query}`);

		return trashPageSchema.parse(response.json());
	}

	async function trashedNames(person: Person): Promise<ReadonlyArray<string>> {
		return (await listTrash(person)).items.map((entry) => entry.node.name);
	}

	describe('moving to the trash', () => {
		it('takes a folder and everything inside it out of the drive, but keeps it counted', async () => {
			const work = await actions.createFolder(ana, ana.rootFolderId, 'Trabalho');
			const reports = await actions.createFolder(ana, work.id, 'Relatórios');
			const file = await actions.uploadFile(ana, reports.id, 'relatório.pdf', SAMPLE_FILES.pdf);

			await trashNode(ana, work.id);

			expect(await actions.listNames(ana, ana.rootFolderId)).toEqual([]);
			expect(await trashedNames(ana)).toEqual(['Trabalho']);
			expect(
				(await actions.send(ana, 'GET', fillPath(API_PATHS.folderPath, { folderId: reports.id }))).statusCode,
			).toBe(404);
			expect((await actions.send(ana, 'GET', fillPath(API_PATHS.fileDownload, { fileId: file.id }))).statusCode).toBe(
				404,
			);
			expect(await actions.readUsage(ana)).toEqual({
				itemCount: 3,
				usedBytes: SAMPLE_FILES.pdf.length,
				reservedBytes: 0,
			});
		});

		it('refuses to trash the root folder', async () => {
			const response = await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: ana.rootFolderId }));

			expect(errorCodeOf(response)).toBe('root_folder_immutable');
		});

		it('lets nothing be created in a trashed folder', async () => {
			const work = await actions.createFolder(ana, ana.rootFolderId, 'Trabalho');

			await trashNode(ana, work.id);

			const folder = await actions.send(ana, 'POST', API_PATHS.folders, { parentId: work.id, name: 'Nova' });
			const upload = await actions.send(ana, 'POST', API_PATHS.uploads, {
				parentId: work.id,
				name: 'a.txt',
				sizeBytes: 3,
			});

			expect(folder.statusCode).toBe(404);
			expect(upload.statusCode).toBe(404);
		});

		it('frees the name for a new item', async () => {
			const notes = await actions.createFolder(ana, ana.rootFolderId, 'Notas');

			await trashNode(ana, notes.id);
			await actions.createFolder(ana, ana.rootFolderId, 'notas');

			expect(await actions.listNames(ana, ana.rootFolderId)).toEqual(['folder:notas']);
		});

		it('lists the most recently trashed first, page by page', async () => {
			for (const name of ['Primeira', 'Segunda', 'Terceira']) {
				await trashNode(ana, (await actions.createFolder(ana, ana.rootFolderId, name)).id);
			}

			const firstPage = await listTrash(ana, '?limit=2');
			const secondPage = await listTrash(ana, `?limit=2&cursor=${firstPage.nextCursor ?? ''}`);

			expect(firstPage.items.map((entry) => entry.node.name)).toEqual(['Terceira', 'Segunda']);
			expect(secondPage.items.map((entry) => entry.node.name)).toEqual(['Primeira']);
			expect(secondPage.nextCursor).toBeNull();
		});

		it('tells what each entry holds, and lists by size or by what goes for good first', async () => {
			const box = await actions.createFolder(ana, ana.rootFolderId, 'Caixa');

			await actions.uploadFile(ana, box.id, 'dentro.zip', SAMPLE_FILES.zip);
			await trashNode(ana, box.id);
			await trashNode(ana, (await actions.uploadFile(ana, ana.rootFolderId, 'nota.txt', SAMPLE_FILES.text)).id);
			await trashNode(ana, (await actions.createFolder(ana, ana.rootFolderId, 'Vazia')).id);

			const recent = await listTrash(ana);

			expect(recent.items.map((entry) => [entry.node.name, entry.sizeBytes])).toEqual([
				['Vazia', 0],
				['nota.txt', SAMPLE_FILES.text.length],
				['Caixa', SAMPLE_FILES.zip.length],
			]);
			expect((await listTrash(ana, '?sort=expiring')).items.map((entry) => entry.node.name)).toEqual([
				'Caixa',
				'nota.txt',
				'Vazia',
			]);

			const firstLargest = await listTrash(ana, '?sort=largest&limit=1');
			const nextLargest = await listTrash(ana, `?sort=largest&limit=2&cursor=${firstLargest.nextCursor ?? ''}`);
			const largest = [...firstLargest.items, ...nextLargest.items].map((entry) => entry.node.name);

			expect(largest[2]).toBe('Vazia');
			expect(largest.slice(0, 2).toSorted()).toEqual(['Caixa', 'nota.txt']);
			// A cursor of one order is no good for another.
			expect(
				(await actions.send(ana, 'GET', `${API_PATHS.trash}?sort=recent&cursor=${firstLargest.nextCursor ?? ''}`))
					.statusCode,
			).toBe(400);
		});
	});

	describe('looking at a trashed file', () => {
		it('gives its owner a short link, and nobody else, and nothing outside the trash', async () => {
			const bruno = await actions.signInPerson('bruno@example.com');
			const trashed = await actions.uploadFile(ana, ana.rootFolderId, 'antigo.pdf', SAMPLE_FILES.pdf);
			const kept = await actions.uploadFile(ana, ana.rootFolderId, 'atual.pdf', SAMPLE_FILES.pdf);
			const pathOf = (fileId: string): string => fillPath(API_PATHS.trashFileDownload, { fileId });

			await trashNode(ana, trashed.id);

			const link = await actions.send(ana, 'GET', pathOf(trashed.id));

			expect(link.statusCode).toBe(200);
			expect(downloadLinkSchema.parse(link.json()).url).toContain('http');
			expect((await actions.send(bruno, 'GET', pathOf(trashed.id))).statusCode).toBe(404);
			expect((await actions.send(ana, 'GET', pathOf(kept.id))).statusCode).toBe(404);
			// And the drive's own link still refuses it.
			expect(
				(await actions.send(ana, 'GET', fillPath(API_PATHS.fileDownload, { fileId: trashed.id }))).statusCode,
			).toBe(404);
		});
	});

	describe('restoring', () => {
		it('brings the folder back where it was, with everything inside it', async () => {
			const work = await actions.createFolder(ana, ana.rootFolderId, 'Trabalho');
			const reports = await actions.createFolder(ana, work.id, 'Relatórios');
			const batchId = await trashNode(ana, work.id);
			const response = await restore(ana, [{ batchId }]);

			expect(restoreResponseSchema.parse(response.json()).items.map((item) => item.name)).toEqual(['Trabalho']);
			expect(await actions.listNames(ana, work.id)).toEqual(['folder:Relatórios']);
			expect(await actions.listNames(ana, reports.id)).toEqual([]);
			expect(await trashedNames(ana)).toEqual([]);
		});

		it('brings an item back to the root when its folder is in the trash too', async () => {
			const work = await actions.createFolder(ana, ana.rootFolderId, 'Trabalho');
			const loose = await actions.createFolder(ana, work.id, 'Solta');
			const looseBatch = await trashNode(ana, loose.id);

			await trashNode(ana, work.id);
			await restore(ana, [{ batchId: looseBatch }]);

			expect(await actions.listNames(ana, ana.rootFolderId)).toEqual(['folder:Solta']);
		});

		it('leaves inside the trash what was trashed on its own before its folder', async () => {
			const work = await actions.createFolder(ana, ana.rootFolderId, 'Trabalho');
			const file = await actions.uploadFile(ana, work.id, 'notas.txt', SAMPLE_FILES.text);
			const fileBatch = await trashNode(ana, file.id);
			const folderBatch = await trashNode(ana, work.id);

			await restore(ana, [{ batchId: folderBatch }]);
			expect(await actions.listNames(ana, work.id)).toEqual([]);
			await restore(ana, [{ batchId: fileBatch }]);
			expect(await actions.listNames(ana, work.id)).toEqual(['file:notas.txt']);
		});

		it('reports a taken name, with what holds it and where, and restores nothing', async () => {
			const notes = await actions.createFolder(ana, ana.rootFolderId, 'Notas');
			const batchId = await trashNode(ana, notes.id);
			const existing = await actions.createFolder(ana, ana.rootFolderId, 'notas');
			const response = await restore(ana, [{ batchId }]);
			const error = errorResponseSchema.parse(response.json()).error;
			const details = restoreConflictDetailsSchema.parse(error.details);

			expect(response.statusCode).toBe(409);
			expect(error.code).toBe('restore_conflict');
			expect(details.conflicts).toEqual([
				{
					batchId,
					name: 'Notas',
					kind: 'folder',
					destination: { id: ana.rootFolderId, name: '', isRoot: true },
					existing: { id: existing.id, kind: existing.kind },
				},
			]);
			expect(await trashedNames(ana)).toEqual(['Notas']);
		});

		it('renames with the first free suffix, keeping the extension', async () => {
			const first = await actions.uploadFile(ana, ana.rootFolderId, 'relatório.pdf', SAMPLE_FILES.pdf);
			const firstBatch = await trashNode(ana, first.id);

			await actions.uploadFile(ana, ana.rootFolderId, 'relatório.pdf', SAMPLE_FILES.pdf);
			await actions.uploadFile(ana, ana.rootFolderId, 'relatório (2).pdf', SAMPLE_FILES.pdf);

			const response = await restore(ana, [{ batchId: firstBatch, resolution: 'rename' }]);

			expect(restoreResponseSchema.parse(response.json()).items[0]?.name).toBe('relatório (3).pdf');
		});

		it('overwrites by sending the item in the way to the trash, where it can be restored', async () => {
			const old = await actions.createFolder(ana, ana.rootFolderId, 'Notas');
			const batchId = await trashNode(ana, old.id);
			const newer = await actions.createFolder(ana, ana.rootFolderId, 'Notas');

			await actions.createFolder(ana, newer.id, 'Dentro da nova');

			const response = await restore(ana, [{ batchId, resolution: 'overwrite' }]);

			expect(response.statusCode).toBe(200);
			expect(await actions.listNames(ana, old.id)).toEqual([]);
			expect(await trashedNames(ana)).toEqual(['Notas']);
			expect((await listTrash(ana)).items[0]?.node.id).toBe(newer.id);
		});

		it('writes the links the trash ends into the security trail, and the overwritten item into its history', async () => {
			const old = await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', SAMPLE_FILES.pdf);
			const batchId = await trashNode(ana, old.id);
			const newer = await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', SAMPLE_FILES.pdf);
			const linksPath = fillPath(API_PATHS.fileShareLinks, { fileId: newer.id });

			await actions.send(ana, 'POST', linksPath, { expiresInSeconds: 86_400 });
			await actions.send(ana, 'POST', linksPath, { expiresInSeconds: 86_400 });
			await restore(ana, [{ batchId, resolution: 'overwrite' }]);

			const revoked = await testApp.database.pool.query(
				"select count(*)::int as count from audit_events where action = 'share_link_revoked'",
			);
			// Read in the table: the history route serves items outside the trash only.
			const history = await testApp.database.pool.query('select kind from node_events where node_id = $1', [newer.id]);

			expect(revoked.rows[0]?.count).toBe(2);
			expect(history.rows.map((row: { kind: string }) => row.kind)).toContain('trashed');
		});

		it('says how many links the trash ended, leaving out one revoked by hand, and restoring says they stay ended', async () => {
			const work = await actions.createFolder(ana, ana.rootFolderId, 'Trabalho');
			const file = await actions.uploadFile(ana, work.id, 'contrato.pdf', SAMPLE_FILES.pdf);
			const linksPath = fillPath(API_PATHS.fileShareLinks, { fileId: file.id });

			await actions.send(ana, 'POST', linksPath, { expiresInSeconds: ONE_DAY_SECONDS });
			await actions.send(ana, 'POST', fillPath(API_PATHS.folderUploadLinks, { folderId: work.id }), {
				expiresInSeconds: ONE_DAY_SECONDS,
			});

			const revokedByHand = createdShareLinkSchema.parse(
				(await actions.send(ana, 'POST', linksPath, { expiresInSeconds: ONE_DAY_SECONDS })).json(),
			);

			await actions.send(ana, 'POST', fillPath(API_PATHS.shareLinkRevoke, { linkId: revokedByHand.link.id }));

			const trashed = trashedNodeResponseSchema.parse(
				(await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: work.id }))).json(),
			);
			const restored = restoreResponseSchema.parse((await restore(ana, [{ batchId: trashed.batchId }])).json());

			expect(trashed.revokedLinkCount).toBe(2);
			expect(restored.revokedLinkCount).toBe(2);
		});

		it('says no link ended for an item that had none, and counts them across items sent together', async () => {
			const bare = await actions.createFolder(ana, ana.rootFolderId, 'Vazia');
			const shared = await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', SAMPLE_FILES.pdf);

			await actions.send(ana, 'POST', fillPath(API_PATHS.fileShareLinks, { fileId: shared.id }), {
				expiresInSeconds: ONE_DAY_SECONDS,
			});

			const bareBatch = trashedNodeResponseSchema.parse(
				(await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: bare.id }))).json(),
			);
			const restored = restoreResponseSchema.parse((await restore(ana, [{ batchId: bareBatch.batchId }])).json());
			const together = trashedNodesResponseSchema.parse(
				(await actions.send(ana, 'POST', API_PATHS.nodesTrash, { nodeIds: [bare.id, shared.id] })).json(),
			);

			expect(bareBatch.revokedLinkCount).toBe(0);
			expect(restored.revokedLinkCount).toBe(0);
			expect(together.revokedLinkCount).toBe(1);
		});

		it('sees a conflict between two items restored together, and resolves both when asked', async () => {
			const first = await actions.createFolder(ana, ana.rootFolderId, 'Notas');
			const firstBatch = await trashNode(ana, first.id);
			const second = await actions.createFolder(ana, ana.rootFolderId, 'Notas');
			const secondBatch = await trashNode(ana, second.id);
			const unresolved = await restore(ana, [{ batchId: firstBatch }, { batchId: secondBatch }]);
			const conflicts = restoreConflictDetailsSchema.parse(
				errorResponseSchema.parse(unresolved.json()).error.details,
			).conflicts;

			expect(conflicts.map((conflict) => conflict.batchId)).toEqual([secondBatch]);
			expect(await actions.listNames(ana, ana.rootFolderId)).toEqual([]);

			await restore(ana, [
				{ batchId: firstBatch, resolution: 'rename' },
				{ batchId: secondBatch, resolution: 'rename' },
			]);

			expect(await actions.listNames(ana, ana.rootFolderId)).toEqual(['folder:Notas', 'folder:Notas (2)']);
		});

		it('refuses more items than a request may carry', async () => {
			const items = Array.from({ length: 101 }, () => ({ batchId: '01900000-0000-7000-8000-000000000001' }));

			expect(errorCodeOf(await restore(ana, items))).toBe('validation_failed');
		});
	});

	describe('finding', () => {
		it('finds by part of the name, and says where each item goes back to', async () => {
			const home = await actions.createFolder(ana, ana.rootFolderId, 'Casa');
			const rent = await actions.uploadFile(ana, home.id, 'aluguel.pdf', SAMPLE_FILES.pdf);
			const notes = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', SAMPLE_FILES.text);

			await trashNode(ana, rent.id);
			await trashNode(ana, notes.id);

			const found = await listTrash(ana, `?q=${encodeURIComponent('ALUG')}`);

			expect(found.items.map((entry) => entry.node.name)).toEqual(['aluguel.pdf']);
			expect(found.items[0]?.origin).toEqual({ id: home.id, name: 'Casa', isRoot: false });

			// Its folder in the trash too: there is nowhere to show.
			await trashNode(ana, home.id);

			const rentEntry = (await listTrash(ana)).items.find((entry) => entry.node.name === 'aluguel.pdf');

			expect(rentEntry?.origin).toBeNull();
		});

		it('narrows to the kind of what was trashed, and counts each kind under the name typed', async () => {
			const bruno = await actions.signInPerson('bruno@example.com');
			const home = await actions.createFolder(ana, ana.rootFolderId, 'Casa de praia');

			await actions.uploadFile(ana, home.id, 'praia.png', SAMPLE_FILES.png);

			const notes = await actions.uploadFile(ana, ana.rootFolderId, 'praia.txt', SAMPLE_FILES.text);
			const rent = await actions.uploadFile(ana, ana.rootFolderId, 'aluguel.pdf', SAMPLE_FILES.pdf);
			const his = await actions.uploadFile(bruno, bruno.rootFolderId, 'dele.txt', SAMPLE_FILES.text);

			await trashNode(ana, home.id);
			await trashNode(ana, notes.id);
			await trashNode(ana, rent.id);
			await trashNode(bruno, his.id);

			const folders = await listTrash(ana, '?type=folder');
			const documents = await listTrash(ana, `?type=document&q=praia`);
			const counts = await actions.send(ana, 'GET', `${API_PATHS.trashTypes}?q=praia`);

			expect(folders.items.map((entry) => entry.node.name)).toEqual(['Casa de praia']);
			expect(documents.items.map((entry) => entry.node.name)).toEqual(['praia.txt']);
			// The image inside the folder went with it: only what the person trashed counts.
			expect(itemTypeCountsSchema.parse(counts.json()).counts).toEqual({
				folder: 1,
				image: 0,
				video: 0,
				document: 1,
				spreadsheet: 0,
				presentation: 0,
				archive: 0,
			});
		});
	});

	describe('emptying', () => {
		it('deletes the trashed rows and objects for good and gives back the slots and the bytes', async () => {
			const work = await actions.createFolder(ana, ana.rootFolderId, 'Trabalho');
			const nested = await actions.createFolder(ana, work.id, 'Fundo');
			const file = await actions.uploadFile(ana, nested.id, 'relatório.pdf', SAMPLE_FILES.pdf);
			const kept = await actions.uploadFile(ana, ana.rootFolderId, 'fica.txt', SAMPLE_FILES.text);
			const storageKey = await actions.storageKeyOf(file.id);

			await trashNode(ana, work.id);

			const response = await actions.send(ana, 'POST', API_PATHS.trashEmpty);
			const audit = await testApp.database.pool.query(
				`select count(*)::int as total from audit_events where action = 'trash_emptied'`,
			);
			const queued = await testApp.database.pool.query('select count(*)::int as total from object_deletions');

			expect(response.json()).toEqual({ removedItems: 3 });
			expect(await trashedNames(ana)).toEqual([]);
			expect(await actions.readUsage(ana)).toEqual({
				itemCount: 1,
				usedBytes: SAMPLE_FILES.text.length,
				reservedBytes: 0,
			});
			expect(await testApp.storage.readPublished(storageKey)).toBeNull();
			expect(await testApp.storage.readPublished(await actions.storageKeyOf(kept.id))).not.toBeNull();
			expect(audit.rows[0]?.total).toBe(1);
			expect(queued.rows[0]?.total).toBe(0);
		});

		it('gives back the bytes held by an upload that was pending inside a trashed folder', async () => {
			const work = await actions.createFolder(ana, ana.rootFolderId, 'Trabalho');

			await actions.send(ana, 'POST', API_PATHS.uploads, { parentId: work.id, name: 'a.txt', sizeBytes: 50 });
			await trashNode(ana, work.id);
			await actions.send(ana, 'POST', API_PATHS.trashEmpty);

			expect(await actions.readUsage(ana)).toEqual({ itemCount: 0, usedBytes: 0, reservedBytes: 0 });
		});
	});

	describe('deleting chosen items', () => {
		it('deletes only those for good, leaves the rest in the trash, and gives back their bytes', async () => {
			const gone = await actions.uploadFile(ana, ana.rootFolderId, 'some.pdf', SAMPLE_FILES.pdf);
			const kept = await actions.uploadFile(ana, ana.rootFolderId, 'fica.txt', SAMPLE_FILES.text);
			const storageKey = await actions.storageKeyOf(gone.id);
			const goneBatch = await trashNode(ana, gone.id);

			await trashNode(ana, kept.id);

			const response = await actions.send(ana, 'POST', API_PATHS.trashDelete, { batchIds: [goneBatch] });
			const again = await actions.send(ana, 'POST', API_PATHS.trashDelete, { batchIds: [goneBatch] });
			const audit = await testApp.database.pool.query(
				`select count(*)::int as total from audit_events where action = 'trash_items_deleted'`,
			);

			expect(response.json()).toEqual({ removedItems: 1 });
			expect(again.json()).toEqual({ removedItems: 0 });
			expect(await trashedNames(ana)).toEqual(['fica.txt']);
			expect(await actions.readUsage(ana)).toEqual({
				itemCount: 1,
				usedBytes: SAMPLE_FILES.text.length,
				reservedBytes: 0,
			});
			expect(await testApp.storage.readPublished(storageKey)).toBeNull();
			expect(audit.rows[0]?.total).toBe(1);
		});

		// The file went to the trash on its own, then its folder: deleting the folder for good takes
		// what was inside it, or the folder could not go and would stay behind with no batch.
		async function trashOneAfterTheOther(fileId: string, folderId: string): Promise<void> {
			await trashNode(ana, fileId);
			await trashNode(ana, folderId);
		}

		async function trashTogetherFileFirst(fileId: string, folderId: string): Promise<void> {
			const response = await actions.send(ana, 'POST', API_PATHS.nodesTrash, { nodeIds: [fileId, folderId] });

			expect(response.statusCode).toBe(200);
		}

		it.each([
			['trashed one after the other', trashOneAfterTheOther],
			['trashed together, the file first', trashTogetherFileFirst],
		])('deletes a folder with what is inside it, %s, and the trash can still be emptied', async (_case, trashBoth) => {
			const work = await actions.createFolder(ana, ana.rootFolderId, 'Trabalho');
			const file = await actions.uploadFile(ana, work.id, 'notas.pdf', SAMPLE_FILES.pdf);
			const storageKey = await actions.storageKeyOf(file.id);

			await trashBoth(file.id, work.id);

			const folderBatch = (await listTrash(ana)).items.find((entry) => entry.node.id === work.id)?.batchId ?? '';
			const response = await actions.send(ana, 'POST', API_PATHS.trashDelete, { batchIds: [folderBatch] });
			const left = await testApp.database.pool.query(`select count(*)::int as total from nodes where id in ($1, $2)`, [
				work.id,
				file.id,
			]);

			expect(response.json()).toEqual({ removedItems: 2 });
			expect(left.rows[0]?.total).toBe(0);
			expect(await trashedNames(ana)).toEqual([]);
			expect(await actions.readUsage(ana)).toEqual({ itemCount: 0, usedBytes: 0, reservedBytes: 0 });
			expect(await testApp.storage.readPublished(storageKey)).toBeNull();
			expect((await actions.send(ana, 'POST', API_PATHS.trashEmpty)).statusCode).toBe(200);
		});

		it('refuses an empty list', async () => {
			const response = await actions.send(ana, 'POST', API_PATHS.trashDelete, { batchIds: [] });

			expect(errorCodeOf(response)).toBe('validation_failed');
		});
	});

	describe('for another person', () => {
		it('cannot trash, see, restore or delete what is not theirs', async () => {
			const bruno = await actions.signInPerson('bruno@example.com');
			const work = await actions.createFolder(ana, ana.rootFolderId, 'Trabalho');
			const brunoTrashAttempt = await actions.send(bruno, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: work.id }));
			const batchId = await trashNode(ana, work.id);

			expect(brunoTrashAttempt.statusCode).toBe(404);
			expect(await trashedNames(bruno)).toEqual([]);
			expect((await restore(bruno, [{ batchId }])).statusCode).toBe(404);
			expect((await actions.send(bruno, 'POST', API_PATHS.trashDelete, { batchIds: [batchId] })).json()).toEqual({
				removedItems: 0,
			});
			expect(await trashedNames(ana)).toEqual(['Trabalho']);
		});
	});
});
