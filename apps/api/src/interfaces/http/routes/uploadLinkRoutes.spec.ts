import { setTimeout as sleep } from 'node:timers/promises';
import type { LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	createdUploadLinkSchema,
	driveActivityPageSchema,
	fillPath,
	publicUploadLinkSchema,
	uploadLinkDetailsSchema,
	uploadLinkListSchema,
	uploadTicketSchema,
	type CreatedUploadLink,
	type CreateUploadLinkRequest,
} from '@archeion/shared';

import { createApiActions, errorCodeOf, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, SAME_ORIGIN, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';

const STORAGE_ACCEPTED = 204;
const ONE_DAY_SECONDS = 86_400;
// The wrong passwords one address may try in a minute, whatever the link.
const WRONG_PASSWORD_LIMIT = 10;
// More right-password uploads than that limit: they must not count.
const RIGHT_PASSWORD_UPLOADS = 12;
// The wrong passwords count in fixed windows aligned to the epoch, by the database's clock. Tries
// that straddle the turn of a window land in two counts, and the limit never trips.
const PASSWORD_WINDOW_SECONDS = 60;
// Enough for a test's tries to land in one window even on a loaded machine.
const PASSWORD_TRIES_SECONDS = 15;
const MS_PER_SECOND = 1000;
const WINDOW_TURN_MARGIN_MS = 100;
// Up to a whole margin of waiting for a fresh window, on top of the test itself.
const WINDOW_TEST_TIMEOUT_MS = 45_000;

describe('upload links', () => {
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

	async function waitForRoomInPasswordWindow(): Promise<void> {
		const result = await testApp.database.pool.query<{ secondsLeft: string }>(
			'select $1::int - mod(extract(epoch from now()), $1::int) as "secondsLeft"',
			[PASSWORD_WINDOW_SECONDS],
		);
		const secondsLeft = Number(result.rows[0]?.secondsLeft);

		if (secondsLeft >= PASSWORD_TRIES_SECONDS) {
			return;
		}

		await sleep(secondsLeft * MS_PER_SECOND + WINDOW_TURN_MARGIN_MS);
	}

	async function createLink(
		folderId: string,
		request: Partial<CreateUploadLinkRequest> = {},
	): Promise<CreatedUploadLink> {
		const response = await actions.send(ana, 'POST', fillPath(API_PATHS.folderUploadLinks, { folderId }), {
			expiresInSeconds: ONE_DAY_SECONDS,
			...request,
		});

		expect(response.statusCode).toBe(201);

		return createdUploadLinkSchema.parse(response.json());
	}

	// Someone without a session, from the app's page.
	function publicRequest(
		method: 'GET' | 'POST' | 'DELETE',
		url: string,
		payload?: object,
	): Promise<LightMyRequestResponse> {
		return testApp.app.inject({ method, url, headers: method === 'GET' ? {} : SAME_ORIGIN, payload });
	}

	function startUpload(
		token: string,
		name: string,
		bytes: Uint8Array,
		password: string | null = null,
	): Promise<LightMyRequestResponse> {
		return publicRequest('POST', fillPath(API_PATHS.publicUploadLinkUploads, { token }), {
			name,
			sizeBytes: bytes.length,
			password,
		});
	}

	async function sendFile(
		token: string,
		name: string,
		bytes: Uint8Array,
		password: string | null = null,
	): Promise<LightMyRequestResponse> {
		const start = await startUpload(token, name, bytes, password);

		expect(start.statusCode).toBe(201);

		const ticket = uploadTicketSchema.parse(start.json());

		expect(await testApp.storage.postToStorage(ticket, bytes)).toBe(STORAGE_ACCEPTED);

		return publicRequest('POST', fillPath(API_PATHS.publicUploadLinkComplete, { token, uploadId: ticket.uploadId }));
	}

	it('lets someone without an account send files into the folder, never replacing one there', async () => {
		const inbox = await actions.createFolder(ana, ana.rootFolderId, 'Documentos do contador');

		await actions.uploadFile(ana, inbox.id, 'recibo.pdf', SAMPLE_FILES.pdf);
		const { token, link } = await createLink(inbox.id, { maxFiles: 5 });
		const described = await publicRequest('GET', fillPath(API_PATHS.publicUploadLink, { token }));

		expect(publicUploadLinkSchema.parse(described.json())).toMatchObject({
			folderName: 'Documentos do contador',
			requiresPassword: false,
			filesLeft: 5,
		});

		const completed = await sendFile(token, 'recibo.pdf', SAMPLE_FILES.pdf);

		expect(completed.statusCode).toBe(200);
		expect(completed.json()).toEqual({ name: 'recibo (2).pdf' });
		expect(await actions.listNames(ana, inbox.id)).toEqual(['file:recibo (2).pdf', 'file:recibo.pdf']);

		const listed = uploadLinkListSchema.parse(
			(await actions.send(ana, 'GET', fillPath(API_PATHS.folderUploadLinks, { folderId: inbox.id }))).json(),
		);

		expect(listed.items).toEqual([{ ...link, filesReceived: 1 }]);

		const activity = driveActivityPageSchema.parse(
			(await actions.send(ana, 'GET', `${API_PATHS.activity}?kind=sharing`)).json(),
		);

		expect(activity.items.map((entry) => [entry.event.kind, entry.event.name])).toEqual([
			['received', 'recibo (2).pdf'],
		]);
	});

	it('asks for the password of a link that has one', async () => {
		const inbox = await actions.createFolder(ana, ana.rootFolderId, 'Fotos da festa');
		const { token } = await createLink(inbox.id, { password: 'confete-2026' });

		const withoutPassword = await startUpload(token, 'foto.png', SAMPLE_FILES.png);
		const wrongPassword = await startUpload(token, 'foto.png', SAMPLE_FILES.png, 'serpentina');

		expect(withoutPassword.statusCode).toBe(401);
		expect(errorCodeOf(wrongPassword)).toBe('share_password_invalid');
		expect((await sendFile(token, 'foto.png', SAMPLE_FILES.png, 'confete-2026')).statusCode).toBe(200);
	});

	// The folder's name says whose it is and what for: behind a password it is told only for the right one.
	it('tells nothing of where a protected link sends before the right password', async () => {
		const inbox = await actions.createFolder(ana, ana.rootFolderId, 'Fotos da festa');
		const { token } = await createLink(inbox.id, { password: 'confete-2026' });
		const unlockPath = fillPath(API_PATHS.publicUploadLinkUnlock, { token });

		expect((await publicRequest('GET', fillPath(API_PATHS.publicUploadLink, { token }))).json()).toEqual({
			requiresPassword: true,
		});
		expect(errorCodeOf(await publicRequest('POST', unlockPath, { password: 'serpentina' }))).toBe(
			'share_password_invalid',
		);
		expect(
			uploadLinkDetailsSchema.parse((await publicRequest('POST', unlockPath, { password: 'confete-2026' })).json()),
		).toMatchObject({
			folderName: 'Fotos da festa',
		});
	});

	it(
		'counts only wrong passwords, and past ten in a minute holds back even the right one',
		{ timeout: WINDOW_TEST_TIMEOUT_MS },
		async () => {
			const inbox = await actions.createFolder(ana, ana.rootFolderId, 'Festa');
			const { token } = await createLink(inbox.id, { password: 'confete-2026', maxFiles: RIGHT_PASSWORD_UPLOADS + 1 });

			// A folder of photos sent with the right password uses none of the tries.
			for (let index = 0; index < RIGHT_PASSWORD_UPLOADS; index += 1) {
				expect(
					(await startUpload(token, `foto-${String(index)}.png`, SAMPLE_FILES.png, 'confete-2026')).statusCode,
				).toBe(201);
			}

			await waitForRoomInPasswordWindow();

			for (let index = 0; index < WRONG_PASSWORD_LIMIT; index += 1) {
				expect(errorCodeOf(await startUpload(token, 'foto.png', SAMPLE_FILES.png, 'serpentina'))).toBe(
					'share_password_invalid',
				);
			}

			expect(errorCodeOf(await startUpload(token, 'foto.png', SAMPLE_FILES.png, 'confete-2026'))).toBe('rate_limited');
		},
	);

	it(
		'lets wrong passwords sent at once take no more than the tries left',
		{ timeout: WINDOW_TEST_TIMEOUT_MS },
		async () => {
			const inbox = await actions.createFolder(ana, ana.rootFolderId, 'Festa');
			const { token } = await createLink(inbox.id, { password: 'confete-2026' });

			await waitForRoomInPasswordWindow();

			const tries = Array.from({ length: WRONG_PASSWORD_LIMIT * 2 }, () =>
				startUpload(token, 'foto.png', SAMPLE_FILES.png, 'serpentina'),
			);
			const codes = (await Promise.all(tries)).map(errorCodeOf);

			expect(codes.filter((code) => code === 'share_password_invalid')).toHaveLength(WRONG_PASSWORD_LIMIT);
			expect(codes.filter((code) => code === 'rate_limited')).toHaveLength(WRONG_PASSWORD_LIMIT);
		},
	);

	it('takes no more files than it says, and is gone once it has them all', async () => {
		const inbox = await actions.createFolder(ana, ana.rootFolderId, 'Um só');
		const { token } = await createLink(inbox.id, { maxFiles: 1 });

		expect((await sendFile(token, 'a.txt', SAMPLE_FILES.text)).statusCode).toBe(200);
		expect((await startUpload(token, 'b.txt', SAMPLE_FILES.text)).statusCode).toBe(404);
		expect((await publicRequest('GET', fillPath(API_PATHS.publicUploadLink, { token }))).statusCode).toBe(404);
	});

	it('still checks the content against the extension', async () => {
		const inbox = await actions.createFolder(ana, ana.rootFolderId, 'Caixa');
		const { token } = await createLink(inbox.id);
		const completed = await sendFile(token, 'nota.pdf', SAMPLE_FILES.executable);

		expect(errorCodeOf(completed)).toBe('file_content_rejected');
		expect(await actions.listNames(ana, inbox.id)).toEqual([]);
	});

	it('gives the link its slot back when an upload through it is refused or abandoned', async () => {
		const inbox = await actions.createFolder(ana, ana.rootFolderId, 'Um só');
		const { token } = await createLink(inbox.id, { maxFiles: 1 });

		expect(errorCodeOf(await sendFile(token, 'nota.pdf', SAMPLE_FILES.executable))).toBe('file_content_rejected');

		// Started and never sent: once past its expiry, the next try takes its slot.
		expect((await startUpload(token, 'esquecido.txt', SAMPLE_FILES.text)).statusCode).toBe(201);
		await testApp.database.pool.query(
			"update nodes set upload_expires_at = now() - interval '2 hours' where status = 'pending'",
		);

		expect((await sendFile(token, 'certo.txt', SAMPLE_FILES.text)).statusCode).toBe(200);
		expect(await actions.listNames(ana, inbox.id)).toEqual(['file:certo.txt']);
	});

	it('gives the name and the slot back at once when the sender cancels an upload', async () => {
		const inbox = await actions.createFolder(ana, ana.rootFolderId, 'Um só');
		const { token } = await createLink(inbox.id, { maxFiles: 1 });
		const canceled = uploadTicketSchema.parse((await startUpload(token, 'recibo.txt', SAMPLE_FILES.text)).json());
		const discard = await publicRequest(
			'DELETE',
			fillPath(API_PATHS.publicUploadLinkUpload, { token, uploadId: canceled.uploadId }),
		);

		expect(discard.statusCode).toBe(204);

		const again = await startUpload(token, 'recibo.txt', SAMPLE_FILES.text);

		expect(again.statusCode).toBe(201);
		expect(uploadTicketSchema.parse(again.json()).name).toBe('recibo.txt');
	});

	it('cancels only pending uploads of its own folder', async () => {
		const inbox = await actions.createFolder(ana, ana.rootFolderId, 'Caixa');
		const { token } = await createLink(inbox.id);
		const ownStart = await actions.send(ana, 'POST', API_PATHS.uploads, {
			parentId: ana.rootFolderId,
			name: 'meu.txt',
			sizeBytes: SAMPLE_FILES.text.length,
		});
		const ownTicket = uploadTicketSchema.parse(ownStart.json());
		const sent = await sendFile(token, 'enviado.txt', SAMPLE_FILES.text);
		const sentFile = await testApp.database.pool.query<{ id: string }>(
			"select id from nodes where name = 'enviado.txt'",
		);
		const sentId = sentFile.rows[0]?.id ?? '';

		expect(sent.statusCode).toBe(200);
		expect(
			(
				await publicRequest(
					'DELETE',
					fillPath(API_PATHS.publicUploadLinkUpload, { token, uploadId: ownTicket.uploadId }),
				)
			).statusCode,
		).toBe(404);
		expect(
			(await publicRequest('DELETE', fillPath(API_PATHS.publicUploadLinkUpload, { token, uploadId: sentId })))
				.statusCode,
		).toBe(404);
		expect(await actions.listNames(ana, inbox.id)).toEqual(['file:enviado.txt']);
	});

	it('completes only uploads of its own folder', async () => {
		const inbox = await actions.createFolder(ana, ana.rootFolderId, 'Caixa');
		const { token } = await createLink(inbox.id);
		const ownStart = await actions.send(ana, 'POST', API_PATHS.uploads, {
			parentId: ana.rootFolderId,
			name: 'meu.txt',
			sizeBytes: SAMPLE_FILES.text.length,
		});
		const ownTicket = uploadTicketSchema.parse(ownStart.json());

		await testApp.storage.postToStorage(ownTicket, SAMPLE_FILES.text);

		const hijack = await publicRequest(
			'POST',
			fillPath(API_PATHS.publicUploadLinkComplete, { token, uploadId: ownTicket.uploadId }),
		);

		expect(hijack.statusCode).toBe(404);
	});

	it('stops working once revoked or once its folder goes to the trash, and is the owner’s alone to manage', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const first = await actions.createFolder(ana, ana.rootFolderId, 'Primeira');
		const second = await actions.createFolder(ana, ana.rootFolderId, 'Segunda');
		const revoked = await createLink(first.id);
		const trashed = await createLink(second.id);
		const revokePath = fillPath(API_PATHS.uploadLinkRevoke, { linkId: revoked.link.id });

		expect((await actions.send(bruno, 'POST', revokePath)).statusCode).toBe(404);
		expect(
			(await actions.send(bruno, 'GET', fillPath(API_PATHS.folderUploadLinks, { folderId: first.id }))).statusCode,
		).toBe(404);
		expect((await actions.send(ana, 'POST', revokePath)).statusCode).toBe(204);
		await actions.send(ana, 'POST', fillPath(API_PATHS.nodeTrash, { nodeId: second.id }));

		for (const { token } of [revoked, trashed]) {
			expect((await publicRequest('GET', fillPath(API_PATHS.publicUploadLink, { token }))).statusCode).toBe(404);
			expect((await startUpload(token, 'x.txt', SAMPLE_FILES.text)).statusCode).toBe(404);
		}
	});
});
