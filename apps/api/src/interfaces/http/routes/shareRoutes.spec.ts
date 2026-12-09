import { setTimeout as sleep } from 'node:timers/promises';
import type { LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	activeLinksSchema,
	API_PATHS,
	createdShareLinkSchema,
	fillPath,
	MAX_ACTIVE_SHARE_LINKS_PER_FILE,
	MAX_SHARE_LINK_SECONDS,
	MIN_SHARE_LINK_SECONDS,
	publicShareSchema,
	shareAccessSchema,
	shareDetailsSchema,
	shareLinkListSchema,
	shareLinkSchema,
	trashedNodeResponseSchema,
	type CreatedShareLink,
	type FileDto,
} from '@archeion/shared';

import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, SAME_ORIGIN, TEST_ORIGIN_SECRET, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';
import { VISIT_COOKIE } from '../cookies';

const ONE_DAY = 86_400;
const ONE_WEEK = 7 * ONE_DAY;
const PUBLIC_RATE_LIMIT = 30;
const ACCESS_RATE_LIMIT = 10;
const WRONG_PASSWORDS_PER_LINK = 20;
const WRONG_PASSWORDS_PER_MINUTE = 10;
const PASSWORD = 'lisboa2026';
// The wrong passwords count in fixed windows aligned to the epoch, by the database's clock: a minute
// per address, an hour per link. Tries that straddle the turn of a window land in two counts, and the
// limit never trips.
const ADDRESS_WINDOW_SECONDS = 60;
const LINK_WINDOW_SECONDS = 3600;
// Enough for a test's tries to land in one window even on a loaded machine.
const PASSWORD_TRIES_SECONDS = 15;
const MS_PER_SECOND = 1000;
const WINDOW_TURN_MARGIN_MS = 100;
// Up to a whole margin of waiting for a fresh window, on top of the test itself.
const WINDOW_TEST_TIMEOUT_MS = 45_000;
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

	async function waitForRoomInPasswordWindow(windowSeconds: number): Promise<void> {
		const result = await testApp.database.pool.query<{ secondsLeft: string }>(
			'select $1::int - mod(extract(epoch from now()), $1::int) as "secondsLeft"',
			[windowSeconds],
		);
		const secondsLeft = Number(result.rows[0]?.secondsLeft);

		if (secondsLeft >= PASSWORD_TRIES_SECONDS) {
			return;
		}

		await sleep(secondsLeft * MS_PER_SECOND + WINDOW_TURN_MARGIN_MS);
	}

	function createLink(person: Person, fileId: string, expiresInSeconds = ONE_DAY): Promise<LightMyRequestResponse> {
		return actions.send(person, 'POST', fillPath(API_PATHS.fileShareLinks, { fileId }), { expiresInSeconds });
	}

	async function createLinkOrFail(fileId: string): Promise<CreatedShareLink> {
		const response = await createLink(ana, fileId);

		expect(response.statusCode).toBe(201);

		return createdShareLinkSchema.parse(response.json());
	}

	function createLinkWith(options: {
		password?: string | null;
		maxAccesses?: number | null;
	}): Promise<LightMyRequestResponse> {
		return actions.send(ana, 'POST', fillPath(API_PATHS.fileShareLinks, { fileId: report.id }), {
			expiresInSeconds: ONE_DAY,
			...options,
		});
	}

	function openPublic(token: string, headers: Record<string, string> = {}): Promise<LightMyRequestResponse> {
		return testApp.app.inject({ method: 'GET', url: fillPath(API_PATHS.publicShare, { token }), headers });
	}

	// Opening the file from the public page: no session, the page's origin, the password if any.
	function access(
		token: string,
		password: string | null = null,
		headers: Record<string, string> = {},
	): Promise<LightMyRequestResponse> {
		return testApp.app.inject({
			method: 'POST',
			url: fillPath(API_PATHS.publicShareAccess, { token }),
			headers: { ...SAME_ORIGIN, ...headers },
			payload: { password },
		});
	}

	function unlock(token: string, password: string | null): Promise<LightMyRequestResponse> {
		return testApp.app.inject({
			method: 'POST',
			url: fillPath(API_PATHS.publicShareUnlock, { token }),
			headers: SAME_ORIGIN,
			payload: { password },
		});
	}

	async function linkOf(
		linkId: string,
	): Promise<ReturnType<typeof shareLinkListSchema.parse>['items'][number] | undefined> {
		const response = await actions.send(ana, 'GET', fillPath(API_PATHS.fileShareLinks, { fileId: report.id }));

		return shareLinkListSchema.parse(response.json()).items.find((link) => link.id === linkId);
	}

	async function listLinks(person: Person, fileId: string): Promise<ReadonlyArray<string>> {
		const response = await actions.send(person, 'GET', fillPath(API_PATHS.fileShareLinks, { fileId }));

		return shareLinkListSchema.parse(response.json()).items.map((link) => link.id);
	}

	function revoke(person: Person, linkId: string): Promise<LightMyRequestResponse> {
		return actions.send(person, 'POST', fillPath(API_PATHS.shareLinkRevoke, { linkId }));
	}

	function extend(person: Person, linkId: string): Promise<LightMyRequestResponse> {
		return actions.send(person, 'POST', fillPath(API_PATHS.shareLinkExtend, { linkId }), {
			expiresInSeconds: ONE_WEEK,
		});
	}

	async function trash(nodeId: string): Promise<string> {
		const response = await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId }));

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

	it('lets anyone with the token see the file and then download it, without a session', async () => {
		const { token } = await createLinkOrFail(report.id);
		const share = publicShareSchema.parse((await openPublic(token)).json());
		const granted = shareAccessSchema.parse((await access(token)).json());
		const download = await fetch(granted.download.url);

		expect(share).toEqual({
			name: 'relatório.pdf',
			sizeBytes: SAMPLE_FILES.pdf.length,
			contentType: 'application/pdf',
			requiresPassword: false,
		});
		expect(new Uint8Array(await download.arrayBuffer())).toEqual(SAMPLE_FILES.pdf);
	});

	it('hands out nothing on GET: only the POST counts an access', async () => {
		const created = await createLinkOrFail(report.id);

		await openPublic(created.token);
		await openPublic(created.token);

		expect(await linkOf(created.link.id)).toMatchObject({ accessCount: 0, lastAccessedAt: null });
		expect((await access(created.token)).statusCode).toBe(200);
		expect(await linkOf(created.link.id)).toMatchObject({ accessCount: 1 });
		expect((await linkOf(created.link.id))?.lastAccessedAt).not.toBeNull();
	});

	it('asks for the password of a protected link, and keeps only its Argon2id hash', async () => {
		const created = createdShareLinkSchema.parse((await createLinkWith({ password: PASSWORD })).json());
		const stored = await testApp.database.pool.query('select password_hash from share_links where id = $1', [
			created.link.id,
		]);

		expect(publicShareSchema.parse((await openPublic(created.token)).json()).requiresPassword).toBe(true);
		expect(created.link.hasPassword).toBe(true);
		expect(String(stored.rows[0]?.password_hash)).toMatch(/^\$argon2id\$/);
		expect(JSON.stringify(stored.rows)).not.toContain(PASSWORD);
		expect(errorCodeOf(await access(created.token))).toBe('share_password_invalid');
		expect(errorCodeOf(await access(created.token, 'errada123'))).toBe('share_password_invalid');
		expect((await access(created.token, PASSWORD)).statusCode).toBe(200);
		// A wrong password costs no access.
		expect(await linkOf(created.link.id)).toMatchObject({ accessCount: 1 });
	});

	// A name can be the secret itself: behind a password it is told only for the right one.
	it('tells nothing of a protected file before the right password, and unlocking it costs no access', async () => {
		const created = createdShareLinkSchema.parse((await createLinkWith({ password: PASSWORD, maxAccesses: 1 })).json());

		expect((await openPublic(created.token)).json()).toEqual({ requiresPassword: true });
		expect(errorCodeOf(await unlock(created.token, 'errada123'))).toBe('share_password_invalid');
		expect(errorCodeOf(await unlock(created.token, null))).toBe('share_password_invalid');
		expect(shareDetailsSchema.parse((await unlock(created.token, PASSWORD)).json())).toEqual({
			name: 'relatório.pdf',
			sizeBytes: SAMPLE_FILES.pdf.length,
			contentType: 'application/pdf',
		});
		// The single access is still there for the download, and the download is what uses it up.
		expect((await access(created.token, PASSWORD)).statusCode).toBe(200);
		expect(errorCodeOf(await access(created.token, PASSWORD))).toBe('not_found');
	});

	it(
		'counts wrong passwords at unlocking against the same limit as at opening',
		{ timeout: WINDOW_TEST_TIMEOUT_MS },
		async () => {
			const created = createdShareLinkSchema.parse((await createLinkWith({ password: PASSWORD })).json());

			await waitForRoomInPasswordWindow(ADDRESS_WINDOW_SECONDS);

			for (let index = 0; index < WRONG_PASSWORDS_PER_MINUTE; index += 1) {
				expect(errorCodeOf(await unlock(created.token, 'chute-errado'))).toBe('share_password_invalid');
			}

			expect(errorCodeOf(await access(created.token, PASSWORD))).toBe('rate_limited');
		},
	);

	// In the database, so a second API instance reads the same count; by digest, so neither the address
	// nor the token is kept there.
	it('keeps the count of wrong passwords where every instance reads it, without the address or the token', async () => {
		const created = createdShareLinkSchema.parse((await createLinkWith({ password: PASSWORD })).json());
		const address = '198.51.100.77';
		const fromViewer = { 'x-origin-verify': TEST_ORIGIN_SECRET, 'cloudfront-viewer-address': `${address}:40000` };

		await access(created.token, 'chute-errado', fromViewer);

		const stored = await testApp.database.pool.query<{ key_hash: string; tries: number }>(
			'select key_hash, tries from failed_password_tries',
		);

		expect(stored.rows.map((row) => row.tries)).toEqual([1, 1]);
		expect(JSON.stringify(stored.rows)).not.toContain(address);
		expect(JSON.stringify(stored.rows)).not.toContain(created.token);
	});

	it('refuses a password too short to be one', async () => {
		expect(errorCodeOf(await createLinkWith({ password: '123' }))).toBe('validation_failed');
	});

	it('stops handing out the file after its last access, and then answers like an expired link', async () => {
		const created = createdShareLinkSchema.parse((await createLinkWith({ maxAccesses: 2 })).json());

		expect((await access(created.token)).statusCode).toBe(200);
		expect((await access(created.token)).statusCode).toBe(200);
		expect(errorCodeOf(await access(created.token))).toBe('not_found');
		expect(errorCodeOf(await openPublic(created.token))).toBe('not_found');
		expect(await linkOf(created.link.id)).toBeUndefined();
	});

	// A reload, a lost answer or a download link that ran out would otherwise spend another access.
	it('counts one access per visitor for a while: the same browser opens a one-access link again, someone else does not', async () => {
		const created = createdShareLinkSchema.parse((await createLinkWith({ maxAccesses: 1 })).json());
		const first = await access(created.token);
		const visit = first.cookies.find((cookie) => cookie.name === VISIT_COOKIE);
		const sameBrowser = { cookie: `${VISIT_COOKIE}=${visit?.value ?? ''}` };

		expect(first.statusCode).toBe(200);
		expect(visit).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Strict', path: '/' });
		expect((await openPublic(created.token, sameBrowser)).statusCode).toBe(200);
		expect((await access(created.token, null, sameBrowser)).statusCode).toBe(200);
		expect(errorCodeOf(await access(created.token))).toBe('not_found');
		expect(errorCodeOf(await openPublic(created.token))).toBe('not_found');

		const counted = await testApp.database.pool.query(
			'select access_count as "accessCount" from share_links where id = $1',
			[created.link.id],
		);

		expect(counted.rows).toEqual([{ accessCount: 1 }]);
	});

	it('counts the same browser again once the while has passed', async () => {
		const created = createdShareLinkSchema.parse((await createLinkWith({ maxAccesses: 2 })).json());
		const first = await access(created.token);
		const sameBrowser = {
			cookie: `${VISIT_COOKIE}=${first.cookies.find((cookie) => cookie.name === VISIT_COOKIE)?.value ?? ''}`,
		};

		await testApp.database.pool.query("update share_link_visits set counted_at = now() - interval '1 day'");

		expect((await access(created.token, null, sameBrowser)).statusCode).toBe(200);
		expect(errorCodeOf(await access(created.token))).toBe('not_found');

		const counted = await testApp.database.pool.query(
			'select access_count as "accessCount" from share_links where id = $1',
			[created.link.id],
		);

		expect(counted.rows).toEqual([{ accessCount: 2 }]);
	});

	it('gives a link with one access left to only one of two people opening it at once', async () => {
		const created = createdShareLinkSchema.parse((await createLinkWith({ maxAccesses: 1 })).json());
		const answers = await Promise.all([access(created.token), access(created.token), access(created.token)]);

		expect(answers.map((answer) => answer.statusCode).toSorted((left, right) => left - right)).toEqual([200, 404, 404]);
	});

	it('limits how many times one address tries to open a link per minute', async () => {
		const created = createdShareLinkSchema.parse((await createLinkWith({ password: PASSWORD })).json());

		for (let index = 0; index < ACCESS_RATE_LIMIT; index += 1) {
			await access(created.token, 'chute-errado');
		}

		expect(errorCodeOf(await access(created.token, PASSWORD))).toBe('rate_limited');
	});

	it(
		'limits wrong passwords for one link whatever address they come from',
		{ timeout: WINDOW_TEST_TIMEOUT_MS },
		async () => {
			const created = createdShareLinkSchema.parse((await createLinkWith({ password: PASSWORD })).json());

			await waitForRoomInPasswordWindow(LINK_WINDOW_SECONDS);
			const viewer = (index: number): Record<string, string> => ({
				'x-origin-verify': TEST_ORIGIN_SECRET,
				'cloudfront-viewer-address': `198.51.100.${String(index)}:40000`,
			});

			for (let index = 0; index < WRONG_PASSWORDS_PER_LINK; index += 1) {
				expect(errorCodeOf(await access(created.token, 'chute-errado', viewer(index)))).toBe('share_password_invalid');
			}

			expect(errorCodeOf(await access(created.token, PASSWORD, viewer(WRONG_PASSWORDS_PER_LINK)))).toBe('rate_limited');
		},
	);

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

		await testApp.database.pool.query(`update share_links set expires_at = now() - interval '1 second' where id = $1`, [
			expired.link.id,
		]);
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
		expect(
			(await actions.send(bruno, 'GET', fillPath(API_PATHS.fileShareLinks, { fileId: report.id }))).statusCode,
		).toBe(404);
		expect((await openPublic(created.token)).statusCode).toBe(200);
	});

	it('caps the active links of a file', async () => {
		for (let index = 0; index < MAX_ACTIVE_SHARE_LINKS_PER_FILE; index += 1) {
			await createLinkOrFail(report.id);
		}

		expect(errorCodeOf(await createLink(ana, report.id))).toBe('link_limit_reached');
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

		const audit = await testApp.database.pool.query(
			`select action from audit_events where action::text like 'share_link_%' order by occurred_at`,
		);

		expect(audit.rows.map((row) => row.action)).toEqual(['share_link_created', 'share_link_revoked']);
	});

	it('gives a working link more time, keeping its address, and records it', async () => {
		const created = await createLinkOrFail(report.id);

		await testApp.database.pool.query(`update share_links set expires_at = now() + interval '1 hour' where id = $1`, [
			created.link.id,
		]);

		const response = await extend(ana, created.link.id);
		const extended = shareLinkSchema.parse(response.json());
		const audit = await testApp.database.pool.query(
			`select count(*)::int as total from audit_events where action = 'share_link_extended'`,
		);

		expect(response.statusCode).toBe(200);
		expect(Date.parse(extended.expiresAt) - Date.now()).toBeGreaterThan(ONE_WEEK * 1000 - ONE_DAY * 1000);
		expect((await openPublic(created.token)).statusCode).toBe(200);
		expect(audit.rows[0]?.total).toBe(1);
	});

	it('extends neither a revoked link nor another person link', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const revoked = await createLinkOrFail(report.id);
		const kept = await createLinkOrFail(report.id);

		await revoke(ana, revoked.link.id);

		expect((await extend(ana, revoked.link.id)).statusCode).toBe(404);
		expect((await extend(bruno, kept.link.id)).statusCode).toBe(404);
		expect((await openPublic(revoked.token)).statusCode).toBe(404);
	});

	it('lists every working link of the owner in one place, and none of another person', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const inbox = await actions.createFolder(ana, ana.rootFolderId, 'Recebidos');
		const share = await createLinkOrFail(report.id);
		const revoked = await createLinkOrFail(report.id);

		await revoke(ana, revoked.link.id);
		await actions.send(ana, 'POST', fillPath(API_PATHS.folderUploadLinks, { folderId: inbox.id }), {
			expiresInSeconds: ONE_DAY,
		});
		await access(share.token);

		const listed = activeLinksSchema.parse((await actions.send(ana, 'GET', API_PATHS.activeLinks)).json());
		const othersListed = activeLinksSchema.parse((await actions.send(bruno, 'GET', API_PATHS.activeLinks)).json());

		expect(listed.shares.map((link) => [link.id, link.file.name, link.accessCount])).toEqual([
			[share.link.id, 'relatório.pdf', 1],
		]);
		expect(listed.uploadLinks.map((link) => link.folder.name)).toEqual(['Recebidos']);
		expect(listed.albums).toEqual([]);
		expect(othersListed).toEqual({ shares: [], uploadLinks: [], albums: [], folderLinks: [] });
	});

	it('limits how many tokens one address tries per minute', async () => {
		for (let index = 0; index < PUBLIC_RATE_LIMIT; index += 1) {
			await openPublic(UNKNOWN_TOKEN);
		}

		const response = await openPublic(UNKNOWN_TOKEN);

		expect(response.statusCode).toBe(429);
		expect(errorCodeOf(response)).toBe('rate_limited');
	});

	it('counts each viewer apart behind CloudFront, and trusts the viewer’s address only with the origin secret', async () => {
		const first = { 'x-origin-verify': TEST_ORIGIN_SECRET, 'cloudfront-viewer-address': '198.51.100.10:46532' };
		const second = { 'x-origin-verify': TEST_ORIGIN_SECRET, 'cloudfront-viewer-address': '2001:db8::1:51000' };
		const forged = { 'x-origin-verify': 'not-the-secret', 'cloudfront-viewer-address': '203.0.113.7:40000' };

		for (let index = 0; index < PUBLIC_RATE_LIMIT; index += 1) {
			await openPublic(UNKNOWN_TOKEN, first);
		}

		expect((await openPublic(UNKNOWN_TOKEN, first)).statusCode).toBe(429);
		expect((await openPublic(UNKNOWN_TOKEN, second)).statusCode).toBe(404);

		for (let index = 0; index < PUBLIC_RATE_LIMIT; index += 1) {
			await openPublic(UNKNOWN_TOKEN, forged);
		}

		// Forged, it counted against the connection's address, as a request without any header does.
		expect((await openPublic(UNKNOWN_TOKEN)).statusCode).toBe(429);
	});

	it('refuses a malformed token before looking anything up', async () => {
		expect(errorCodeOf(await openPublic('short'))).toBe('validation_failed');
	});
});
