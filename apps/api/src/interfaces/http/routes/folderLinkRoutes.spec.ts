import type { LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	activeLinksSchema,
	API_PATHS,
	createdFolderLinkSchema,
	fillPath,
	folderBrowseSchema,
	folderLinkDownloadSchema,
	folderLinkListSchema,
	publicFolderSchema,
	trashedNodeResponseSchema,
	type CreatedFolderLink,
	type FolderBrowse,
} from '@archeion/shared';

import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, SAME_ORIGIN, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';

const ONE_DAY_SECONDS = 86_400;
const MADE_UP_TOKEN = 'A'.repeat(43);

type BrowseOptions = { readonly folderId?: string; readonly password?: string | null };

describe('folder links', () => {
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

	async function shareFolder(folderId: string, password: string | null = null): Promise<CreatedFolderLink> {
		const linkRequest = { expiresInSeconds: ONE_DAY_SECONDS, password };
		const response = await actions.send(ana, 'POST', fillPath(API_PATHS.folderFolderLinks, { folderId }), linkRequest);

		expect(response.statusCode).toBe(201);

		return createdFolderLinkSchema.parse(response.json());
	}

	function describeFolder(token: string): Promise<LightMyRequestResponse> {
		return testApp.app.inject({ method: 'GET', url: fillPath(API_PATHS.publicFolderLink, { token }) });
	}

	function browse(token: string, options: BrowseOptions = {}): Promise<LightMyRequestResponse> {
		const payload = { password: options.password ?? null, folderId: options.folderId ?? null };

		return testApp.app.inject({
			method: 'POST',
			url: fillPath(API_PATHS.publicFolderLinkBrowse, { token }),
			headers: SAME_ORIGIN,
			payload,
		});
	}

	function download(token: string, fileId: string, password: string | null = null): Promise<LightMyRequestResponse> {
		const payload = { password, fileId };

		return testApp.app.inject({
			method: 'POST',
			url: fillPath(API_PATHS.publicFolderLinkDownload, { token }),
			headers: SAME_ORIGIN,
			payload,
		});
	}

	async function browsed(token: string, options: BrowseOptions = {}): Promise<FolderBrowse> {
		const response = await browse(token, options);

		expect(response.statusCode).toBe(200);

		return folderBrowseSchema.parse(response.json());
	}

	it('lets anyone with the link go through the folder and what lies under it, and download its files', async () => {
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');
		const beach = await actions.createFolder(ana, trip.id, 'Praia');
		const plan = await actions.uploadFile(ana, trip.id, 'roteiro.pdf', SAMPLE_FILES.pdf);
		const photo = await actions.uploadFile(ana, beach.id, 'mar.png', SAMPLE_FILES.png);
		const { token, link } = await shareFolder(trip.id);

		expect(publicFolderSchema.parse((await describeFolder(token)).json())).toEqual({
			requiresPassword: false,
			name: 'Viagem',
		});

		const top = await browsed(token);

		expect(top.path).toEqual([{ id: trip.id, name: 'Viagem' }]);
		expect(top.items.map((item) => `${item.kind}:${item.name}`)).toEqual(['folder:Praia', 'file:roteiro.pdf']);
		expect(top.items[1]).toEqual({
			kind: 'file',
			id: plan.id,
			name: 'roteiro.pdf',
			sizeBytes: SAMPLE_FILES.pdf.length,
			contentType: 'application/pdf',
			updatedAt: plan.updatedAt,
		});

		const inner = await browsed(token, { folderId: beach.id });

		expect(inner.path.map((folder) => folder.name)).toEqual(['Viagem', 'Praia']);
		expect(inner.items.map((item) => item.name)).toEqual(['mar.png']);

		const handedOut = await download(token, photo.id);

		expect(handedOut.statusCode).toBe(200);
		expect(folderLinkDownloadSchema.parse(handedOut.json()).download.url).toContain(
			await actions.storageKeyOf(photo.id),
		);

		// Going from folder to folder and downloading is one visit.
		const listed = folderLinkListSchema.parse(
			(await actions.send(ana, 'GET', fillPath(API_PATHS.folderFolderLinks, { folderId: trip.id }))).json(),
		);
		const active = activeLinksSchema.parse((await actions.send(ana, 'GET', API_PATHS.activeLinks)).json());

		expect(listed.items).toEqual([{ ...link, accessCount: 1, lastAccessedAt: expect.any(String) }]);
		expect(active.folderLinks).toEqual([
			{
				id: link.id,
				folder: { id: trip.id, name: 'Viagem', isRoot: false },
				accessCount: 1,
				expiresAt: link.expiresAt,
				hasPassword: false,
			},
		]);
	});

	it('opens nothing above or beside the shared folder, nor what went to the trash under it', async () => {
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');
		const old = await actions.createFolder(ana, trip.id, 'Antigas');
		const outside = await actions.createFolder(ana, ana.rootFolderId, 'Banco');
		const statement = await actions.uploadFile(ana, outside.id, 'extrato.pdf', SAMPLE_FILES.pdf);
		const trashedPhoto = await actions.uploadFile(ana, old.id, 'foto.png', SAMPLE_FILES.png);
		const { token } = await shareFolder(trip.id);

		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: old.id }));

		const refused = [
			await browse(token, { folderId: outside.id }),
			await browse(token, { folderId: ana.rootFolderId }),
			await browse(token, { folderId: old.id }),
			await download(token, statement.id),
			await download(token, trashedPhoto.id),
		];

		expect(refused.map((response) => response.statusCode)).toEqual([404, 404, 404, 404, 404]);
		expect((await browsed(token)).items).toEqual([]);
	});

	it('tells nothing behind a password before the right one, and says so of a wrong one', async () => {
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Carta de demissão');
		const letter = await actions.uploadFile(ana, trip.id, 'carta.pdf', SAMPLE_FILES.pdf);
		const { token } = await shareFolder(trip.id, 'segredo-2026');

		expect((await describeFolder(token)).json()).toEqual({ requiresPassword: true });
		expect(errorCodeOf(await browse(token))).toBe('share_password_invalid');
		expect(errorCodeOf(await browse(token, { password: 'errada-123' }))).toBe('share_password_invalid');
		expect(errorCodeOf(await download(token, letter.id, 'errada-123'))).toBe('share_password_invalid');
		expect((await browsed(token, { password: 'segredo-2026' })).items.map((item) => item.name)).toEqual(['carta.pdf']);
		expect((await download(token, letter.id, 'segredo-2026')).statusCode).toBe(200);
	});

	it('answers the same 404 for a made-up link, a revoked one and one whose folder went to the trash', async () => {
		const first = await actions.createFolder(ana, ana.rootFolderId, 'Primeira');
		const second = await actions.createFolder(ana, ana.rootFolderId, 'Segunda');
		const revoked = await shareFolder(first.id);
		const trashed = await shareFolder(second.id);

		expect(
			(await actions.send(ana, 'POST', fillPath(API_PATHS.folderLinkRevoke, { linkId: revoked.link.id }))).statusCode,
		).toBe(204);
		// Revoking again is a no-op.
		expect(
			(await actions.send(ana, 'POST', fillPath(API_PATHS.folderLinkRevoke, { linkId: revoked.link.id }))).statusCode,
		).toBe(204);

		const sentToTrash = await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: second.id }));

		expect(trashedNodeResponseSchema.parse(sentToTrash.json()).revokedLinkCount).toBe(1);

		await actions.send(ana, 'POST', API_PATHS.trashRestore, {
			items: [{ batchId: trashedNodeResponseSchema.parse(sentToTrash.json()).batchId }],
		});

		for (const token of [MADE_UP_TOKEN, revoked.token, trashed.token]) {
			const answers = [await describeFolder(token), await browse(token)];

			expect(answers.map((response) => [response.statusCode, errorCodeOf(response)])).toEqual([
				[404, 'not_found'],
				[404, 'not_found'],
			]);
		}
	});

	it('keeps a folder’s links to its owner, and the whole drive out of them', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const trip = await actions.createFolder(ana, ana.rootFolderId, 'Viagem');
		const { link } = await shareFolder(trip.id);
		const linkRequest = { expiresInSeconds: ONE_DAY_SECONDS };

		expect(
			(await actions.send(bruno, 'POST', fillPath(API_PATHS.folderFolderLinks, { folderId: trip.id }), linkRequest))
				.statusCode,
		).toBe(404);
		expect(
			(await actions.send(bruno, 'GET', fillPath(API_PATHS.folderFolderLinks, { folderId: trip.id }))).statusCode,
		).toBe(404);
		expect(
			(await actions.send(bruno, 'POST', fillPath(API_PATHS.folderLinkRevoke, { linkId: link.id }))).statusCode,
		).toBe(404);
		expect(
			(
				await actions.send(
					ana,
					'POST',
					fillPath(API_PATHS.folderFolderLinks, { folderId: ana.rootFolderId }),
					linkRequest,
				)
			).statusCode,
		).toBe(404);
	});
});
