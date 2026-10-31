import type { LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	createdUploadLinkSchema,
	driveActivityPageSchema,
	fillApiPath,
	publicUploadLinkSchema,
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

	async function createLink(folderId: string, request: Partial<CreateUploadLinkRequest> = {}): Promise<CreatedUploadLink> {
		const response = await actions.send(ana, 'POST', fillApiPath(API_PATHS.folderUploadLinks, { folderId }), {
			expiresInSeconds: ONE_DAY_SECONDS,
			...request,
		});

		expect(response.statusCode).toBe(201);

		return createdUploadLinkSchema.parse(response.json());
	}

	// Someone without a session, from the app's page.
	function publicRequest(method: 'GET' | 'POST', url: string, payload?: object): Promise<LightMyRequestResponse> {
		return testApp.app.inject({ method, url, headers: method === 'GET' ? {} : SAME_ORIGIN, payload });
	}

	function startUpload(token: string, name: string, bytes: Uint8Array, password: string | null = null): Promise<LightMyRequestResponse> {
		return publicRequest('POST', fillApiPath(API_PATHS.publicUploadLinkUploads, { token }), { name, sizeBytes: bytes.length, password });
	}

	async function sendFile(token: string, name: string, bytes: Uint8Array, password: string | null = null): Promise<LightMyRequestResponse> {
		const start = await startUpload(token, name, bytes, password);

		expect(start.statusCode).toBe(201);

		const ticket = uploadTicketSchema.parse(start.json());

		expect(await testApp.storage.postToStorage(ticket, bytes)).toBe(STORAGE_ACCEPTED);

		return publicRequest('POST', fillApiPath(API_PATHS.publicUploadLinkComplete, { token, uploadId: ticket.uploadId }));
	}

	it('lets someone without an account send files into the folder, never replacing one there', async () => {
		const inbox = await actions.createFolder(ana, ana.rootFolderId, 'Documentos do contador');

		await actions.uploadFile(ana, inbox.id, 'recibo.pdf', SAMPLE_FILES.pdf);
		const { token, link } = await createLink(inbox.id, { maxFiles: 5 });
		const described = await publicRequest('GET', fillApiPath(API_PATHS.publicUploadLink, { token }));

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
			(await actions.send(ana, 'GET', fillApiPath(API_PATHS.folderUploadLinks, { folderId: inbox.id }))).json(),
		);

		expect(listed.items).toEqual([{ ...link, filesReceived: 1 }]);

		const activity = driveActivityPageSchema.parse((await actions.send(ana, 'GET', `${API_PATHS.activity}?kind=sharing`)).json());

		expect(activity.items.map((entry) => [entry.event.kind, entry.event.name])).toEqual([['received', 'recibo (2).pdf']]);
	});

	it('asks for the password of a link that has one', async () => {
		const inbox = await actions.createFolder(ana, ana.rootFolderId, 'Fotos da festa');
		const { token } = await createLink(inbox.id, { password: 'confete' });

		const withoutPassword = await startUpload(token, 'foto.png', SAMPLE_FILES.png);
		const wrongPassword = await startUpload(token, 'foto.png', SAMPLE_FILES.png, 'serpentina');

		expect(withoutPassword.statusCode).toBe(401);
		expect(errorCodeOf(wrongPassword)).toBe('share_password_invalid');
		expect((await sendFile(token, 'foto.png', SAMPLE_FILES.png, 'confete')).statusCode).toBe(200);
	});

	it('takes no more files than it says, and is gone once it has them all', async () => {
		const inbox = await actions.createFolder(ana, ana.rootFolderId, 'Um só');
		const { token } = await createLink(inbox.id, { maxFiles: 1 });

		expect((await sendFile(token, 'a.txt', SAMPLE_FILES.text)).statusCode).toBe(200);
		expect((await startUpload(token, 'b.txt', SAMPLE_FILES.text)).statusCode).toBe(404);
		expect((await publicRequest('GET', fillApiPath(API_PATHS.publicUploadLink, { token }))).statusCode).toBe(404);
	});

	it('still checks the content against the extension', async () => {
		const inbox = await actions.createFolder(ana, ana.rootFolderId, 'Caixa');
		const { token } = await createLink(inbox.id);
		const completed = await sendFile(token, 'nota.pdf', SAMPLE_FILES.executable);

		expect(errorCodeOf(completed)).toBe('file_content_rejected');
		expect(await actions.listNames(ana, inbox.id)).toEqual([]);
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

		const hijack = await publicRequest('POST', fillApiPath(API_PATHS.publicUploadLinkComplete, { token, uploadId: ownTicket.uploadId }));

		expect(hijack.statusCode).toBe(404);
	});

	it('stops working once revoked or once its folder goes to the trash, and is the owner’s alone to manage', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const first = await actions.createFolder(ana, ana.rootFolderId, 'Primeira');
		const second = await actions.createFolder(ana, ana.rootFolderId, 'Segunda');
		const revoked = await createLink(first.id);
		const trashed = await createLink(second.id);
		const revokePath = fillApiPath(API_PATHS.uploadLinkRevoke, { linkId: revoked.link.id });

		expect((await actions.send(bruno, 'POST', revokePath)).statusCode).toBe(404);
		expect((await actions.send(bruno, 'GET', fillApiPath(API_PATHS.folderUploadLinks, { folderId: first.id }))).statusCode).toBe(404);
		expect((await actions.send(ana, 'POST', revokePath)).statusCode).toBe(204);
		await actions.send(ana, 'POST', fillApiPath(API_PATHS.nodeTrash, { nodeId: second.id }));

		for (const { token } of [revoked, trashed]) {
			expect((await publicRequest('GET', fillApiPath(API_PATHS.publicUploadLink, { token }))).statusCode).toBe(404);
			expect((await startUpload(token, 'x.txt', SAMPLE_FILES.text)).statusCode).toBe(404);
		}
	});
});
