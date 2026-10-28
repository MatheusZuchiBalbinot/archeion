import type { LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	createdShareLinkSchema,
	fillApiPath,
	MAX_ACTIVE_SHARE_LINKS_PER_FILE,
	MAX_SHARE_LINK_SECONDS,
	MIN_SHARE_LINK_SECONDS,
	publicShareSchema,
	shareLinkListSchema,
	trashedNodeResponseSchema,
	type CreatedShareLink,
	type FileDto,
} from '@archeion/shared';

import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';

const ONE_DAY = 86_400;
const PUBLIC_RATE_LIMIT = 30;
const UNKNOWN_TOKEN = 'A'.repeat(43);

describe('share links', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let ana: Person;
	let report: FileDto;

	beforeEach(async () => {
		testApp = await buildTestApp();
		actions = createApiActions(testApp);
		ana = await actions.signInPerson('ana@example.com');
		report = await actions.uploadFile(ana, ana.rootFolderId, 'relatório.pdf', SAMPLE_FILES.pdf);
	});

	afterEach(async () => {
		await testApp.close();
	});

	function createLink(person: Person, fileId: string, expiresInSeconds = ONE_DAY): Promise<LightMyRequestResponse> {
		return actions.send(person, 'POST', fillApiPath(API_PATHS.fileShareLinks, { fileId }), { expiresInSeconds });
	}

	async function createLinkOrFail(fileId: string): Promise<CreatedShareLink> {
		const response = await createLink(ana, fileId);

		expect(response.statusCode).toBe(201);

		return createdShareLinkSchema.parse(response.json());
	}

	function openPublic(token: string): Promise<LightMyRequestResponse> {
		return testApp.app.inject({ method: 'GET', url: fillApiPath(API_PATHS.publicShare, { token }) });
	}

	async function listLinks(person: Person, fileId: string): Promise<ReadonlyArray<string>> {
		const response = await actions.send(person, 'GET', fillApiPath(API_PATHS.fileShareLinks, { fileId }));

		return shareLinkListSchema.parse(response.json()).items.map((link) => link.id);
	}

	function revoke(person: Person, linkId: string): Promise<LightMyRequestResponse> {
		return actions.send(person, 'POST', fillApiPath(API_PATHS.shareLinkRevoke, { linkId }));
	}

	async function trash(nodeId: string): Promise<string> {
		const response = await actions.send(ana, 'POST', fillApiPath(API_PATHS.nodeTrash, { nodeId }));

		return trashedNodeResponseSchema.parse(response.json()).batchId;
	}

	it('gives a token once and keeps only its hash', async () => {
		const created = await createLinkOrFail(report.id);
		const stored = await testApp.database.pool.query('select token_hash from share_links');

		expect(created.token).toHaveLength(43);
		expect(stored.rows[0]?.token_hash).toMatch(/^[0-9a-f]{64}$/);
		expect(JSON.stringify(stored.rows)).not.toContain(created.token);
		expect(JSON.stringify(await listLinks(ana, report.id))).not.toContain(created.token);
	});

	it('lets anyone with the token download the file, without a session', async () => {
		const { token } = await createLinkOrFail(report.id);
		const share = publicShareSchema.parse((await openPublic(token)).json());
		const download = await fetch(share.download.url);

		expect(share).toMatchObject({ name: 'relatório.pdf', sizeBytes: SAMPLE_FILES.pdf.length, contentType: 'application/pdf' });
		expect(new Uint8Array(await download.arrayBuffer())).toEqual(SAMPLE_FILES.pdf);
	});

	it.each([
		['shorter than an hour', MIN_SHARE_LINK_SECONDS - 1],
		['longer than thirty days', MAX_SHARE_LINK_SECONDS + 1],
	])('refuses a link %s', async (_case, expiresInSeconds) => {
		expect(errorCodeOf(await createLink(ana, report.id, expiresInSeconds))).toBe('validation_failed');
	});

	it('only shares files, and only the owner own files', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');

		expect((await createLink(ana, ana.rootFolderId)).statusCode).toBe(404);
		expect((await createLink(bruno, report.id)).statusCode).toBe(404);
	});

	it('answers the same 404 for an unknown, expired or revoked token', async () => {
		const expired = await createLinkOrFail(report.id);
		const revoked = await createLinkOrFail(report.id);

		await testApp.database.pool.query(`update share_links set expires_at = now() - interval '1 second' where id = $1`, [expired.link.id]);
		await revoke(ana, revoked.link.id);

		for (const token of [UNKNOWN_TOKEN, expired.token, revoked.token]) {
			const response = await openPublic(token);

			expect(response.statusCode).toBe(404);
			expect(errorCodeOf(response)).toBe('not_found');
		}
	});

	it('lists only the active links, and revoking twice is harmless', async () => {
		const kept = await createLinkOrFail(report.id);
		const dropped = await createLinkOrFail(report.id);

		expect((await revoke(ana, dropped.link.id)).statusCode).toBe(204);
		expect((await revoke(ana, dropped.link.id)).statusCode).toBe(204);
		expect(await listLinks(ana, report.id)).toEqual([kept.link.id]);
	});

	it('lets nobody else revoke or list a link', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const created = await createLinkOrFail(report.id);

		expect((await revoke(bruno, created.link.id)).statusCode).toBe(404);
		expect((await actions.send(bruno, 'GET', fillApiPath(API_PATHS.fileShareLinks, { fileId: report.id }))).statusCode).toBe(404);
		expect((await openPublic(created.token)).statusCode).toBe(200);
	});

	it('caps the active links of a file', async () => {
		for (let index = 0; index < MAX_ACTIVE_SHARE_LINKS_PER_FILE; index += 1) {
			await createLinkOrFail(report.id);
		}

		expect(errorCodeOf(await createLink(ana, report.id))).toBe('share_link_limit_reached');
	});

	it('cuts every link of a trashed folder, and a restore does not bring them back', async () => {
		const folder = await actions.createFolder(ana, ana.rootFolderId, 'Compartilhados');
		const inside = await actions.uploadFile(ana, folder.id, 'dentro.pdf', SAMPLE_FILES.pdf);
		const { token } = await createLinkOrFail(inside.id);
		const batchId = await trash(folder.id);

		expect((await openPublic(token)).statusCode).toBe(404);
		await actions.send(ana, 'POST', API_PATHS.trashRestore, { items: [{ batchId }] });
		expect((await openPublic(token)).statusCode).toBe(404);
		expect(await listLinks(ana, inside.id)).toEqual([]);
	});

	it('never leaves a working link when a link and a trashing race each other', async () => {
		const [created] = await Promise.all([createLink(ana, report.id), trash(report.id)]);
		const batches = await testApp.database.pool.query('select id from trash_batches');

		await actions.send(ana, 'POST', API_PATHS.trashRestore, { items: [{ batchId: String(batches.rows[0]?.id) }] });

		if (created.statusCode === 201) {
			expect((await openPublic(createdShareLinkSchema.parse(created.json()).token)).statusCode).toBe(404);
		} else {
			expect(created.statusCode).toBe(404);
		}
	});

	it('deletes the links with the file when the trash is emptied', async () => {
		await createLinkOrFail(report.id);
		await trash(report.id);

		const response = await actions.send(ana, 'POST', API_PATHS.trashEmpty);
		const links = await testApp.database.pool.query('select count(*)::int as total from share_links');

		expect(response.statusCode).toBe(200);
		expect(links.rows[0]?.total).toBe(0);
	});

	it('records making and revoking a link in the audit log', async () => {
		const created = await createLinkOrFail(report.id);

		await revoke(ana, created.link.id);

		const audit = await testApp.database.pool.query(`select action from audit_events where action::text like 'share_link_%' order by occurred_at`);

		expect(audit.rows.map((row) => row.action)).toEqual(['share_link_created', 'share_link_revoked']);
	});

	it('limits how many tokens one address tries per minute', async () => {
		for (let index = 0; index < PUBLIC_RATE_LIMIT; index += 1) {
			await openPublic(UNKNOWN_TOKEN);
		}

		const response = await openPublic(UNKNOWN_TOKEN);

		expect(response.statusCode).toBe(429);
		expect(errorCodeOf(response)).toBe('rate_limited');
	});

	it('refuses a malformed token before looking anything up', async () => {
		expect(errorCodeOf(await openPublic('short'))).toBe('validation_failed');
	});
});
