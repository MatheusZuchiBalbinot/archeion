import type { LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	downloadLinkSchema,
	errorResponseSchema,
	fileSchema,
	fillPath,
	MAX_FILE_SIZE_BYTES,
	MAX_ITEMS_PER_USER,
	meResponseSchema,
	nodePageSchema,
	trashPageSchema,
	uploadTicketSchema,
	USER_QUOTA_BYTES,
	type FileDto,
	type UploadTicket,
} from '@archeion/shared';

import { STORAGE_BUDGET_BYTES } from '../../../constants/archeion';
import { createApiActions, type ApiActions } from '../../../test/apiActions';
import { buildTestApp, SAME_ORIGIN, type TestApp } from '../../../test/buildTestApp';
import { SAMPLE_FILES } from '../../../test/sampleFiles';

type Person = {
	readonly id: string;
	readonly cookie: string;
	readonly rootFolderId: string;
};

type Usage = {
	readonly itemCount: number;
	readonly usedBytes: number;
	readonly reservedBytes: number;
};

const NO_USAGE: Usage = { itemCount: 0, usedBytes: 0, reservedBytes: 0 };
const STORAGE_ACCEPTED = 204;
const UPLOAD_RATE_LIMIT = 60;

describe('uploads', () => {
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
		const me = meResponseSchema.parse(
			(await testApp.app.inject({ method: 'GET', url: API_PATHS.me, headers: { cookie } })).json(),
		);

		return { id: me.id, cookie, rootFolderId: me.rootFolderId };
	}

	function startUpload(
		person: Person,
		name: string,
		sizeBytes: number,
		parentId = person.rootFolderId,
	): Promise<LightMyRequestResponse> {
		const headers = { ...SAME_ORIGIN, cookie: person.cookie };

		return testApp.app.inject({
			method: 'POST',
			url: API_PATHS.uploads,
			headers,
			payload: { parentId, name, sizeBytes },
		});
	}

	async function startUploadOrFail(person: Person, name: string, sizeBytes: number): Promise<UploadTicket> {
		const response = await startUpload(person, name, sizeBytes);

		expect(response.statusCode).toBe(201);

		return uploadTicketSchema.parse(response.json());
	}

	function completeUpload(person: Person, uploadId: string): Promise<LightMyRequestResponse> {
		const url = fillPath(API_PATHS.uploadComplete, { uploadId });

		return testApp.app.inject({ method: 'POST', url, headers: { ...SAME_ORIGIN, cookie: person.cookie } });
	}

	// The whole round trip a browser makes: ticket, file straight to storage, then the check.
	async function uploadFile(person: Person, name: string, bytes: Uint8Array): Promise<LightMyRequestResponse> {
		const ticket = await startUploadOrFail(person, name, bytes.length);

		expect(await testApp.storage.postToStorage(ticket, bytes)).toBe(STORAGE_ACCEPTED);

		return completeUpload(person, ticket.uploadId);
	}

	async function uploadFileOrFail(person: Person, name: string, bytes: Uint8Array): Promise<FileDto> {
		const response = await uploadFile(person, name, bytes);

		expect(response.statusCode).toBe(200);

		return fileSchema.parse(response.json());
	}

	async function listRoot(person: Person): Promise<ReadonlyArray<string>> {
		const url = fillPath(API_PATHS.folderChildren, { folderId: person.rootFolderId });
		const page = nodePageSchema.parse(
			(await testApp.app.inject({ method: 'GET', url, headers: { cookie: person.cookie } })).json(),
		);

		return page.items.map((item) => `${item.kind}:${item.name}`);
	}

	async function readUsage(person: Person): Promise<Usage> {
		const result = await testApp.database.pool.query(
			'select item_count, used_bytes, reserved_bytes from users where id = $1',
			[person.id],
		);
		const row = result.rows[0];

		return {
			itemCount: Number(row?.item_count),
			usedBytes: Number(row?.used_bytes),
			reservedBytes: Number(row?.reserved_bytes),
		};
	}

	async function setUsage(person: Person, usage: Partial<Usage>): Promise<void> {
		const current = await readUsage(person);
		const next = { ...current, ...usage };
		const statement = 'update users set item_count = $1, used_bytes = $2, reserved_bytes = $3 where id = $4';

		await testApp.database.pool.query(statement, [next.itemCount, next.usedBytes, next.reservedBytes, person.id]);
	}

	async function storageKeyOf(fileId: string): Promise<string> {
		const result = await testApp.database.pool.query('select storage_key from nodes where id = $1', [fileId]);

		return String(result.rows[0]?.storage_key);
	}

	function errorCodeOf(response: LightMyRequestResponse): string {
		return errorResponseSchema.parse(response.json()).error.code;
	}

	describe('a file whose content matches its name', () => {
		it.each([
			['relatório.pdf', SAMPLE_FILES.pdf, 'application/pdf'],
			['foto.png', SAMPLE_FILES.png, 'image/png'],
			['foto.JPG', SAMPLE_FILES.jpeg, 'image/jpeg'],
			['contrato.docx', SAMPLE_FILES.docx, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
			['contas.xlsx', SAMPLE_FILES.xlsx, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
			['pacote.zip', SAMPLE_FILES.zip, 'application/zip'],
			['contas.csv', SAMPLE_FILES.text, 'text/csv; charset=utf-8'],
			['viagem.mp4', SAMPLE_FILES.mp4, 'video/mp4'],
			['audio.mp3', SAMPLE_FILES.mp3, 'audio/mpeg'],
			['gravação.m4a', SAMPLE_FILES.m4a, 'audio/x-m4a'],
			['video.mov', SAMPLE_FILES.mov, 'video/quicktime'],
			['texto.odt', SAMPLE_FILES.odt, 'application/vnd.oasis.opendocument.text'],
			['contas.ods', SAMPLE_FILES.ods, 'application/vnd.oasis.opendocument.spreadsheet'],
			['dados.json', SAMPLE_FILES.json, 'application/json; charset=utf-8'],
		])('publishes %s with its checked content type', async (name, bytes, contentType) => {
			const file = await uploadFileOrFail(ana, name, bytes);
			const published = await testApp.storage.readPublished(await storageKeyOf(file.id));

			expect(file).toMatchObject({
				kind: 'file',
				name,
				sizeBytes: bytes.length,
				contentType,
				parentId: ana.rootFolderId,
			});
			expect(published?.contentType).toBe(contentType);
			expect(published?.bytes).toEqual(bytes);
		});

		it('moves the bytes from reserved to used and keeps the item counted', async () => {
			await uploadFileOrFail(ana, 'relatório.pdf', SAMPLE_FILES.pdf);

			expect(await readUsage(ana)).toEqual({ itemCount: 1, usedBytes: SAMPLE_FILES.pdf.length, reservedBytes: 0 });
		});

		it('leaves nothing under pending/ once published', async () => {
			const file = await uploadFileOrFail(ana, 'relatório.pdf', SAMPLE_FILES.pdf);

			expect(await testApp.storage.listKeys(`pending/${await storageKeyOf(file.id)}`)).toEqual([]);
		});

		it('lists files after the folders, each group by name', async () => {
			await uploadFileOrFail(ana, 'b.txt', SAMPLE_FILES.text);
			await uploadFileOrFail(ana, 'A.txt', SAMPLE_FILES.text);
			await testApp.app.inject({
				method: 'POST',
				url: API_PATHS.folders,
				headers: { ...SAME_ORIGIN, cookie: ana.cookie },
				payload: { parentId: ana.rootFolderId, name: 'Zeta' },
			});

			expect(await listRoot(ana)).toEqual(['folder:Zeta', 'file:A.txt', 'file:b.txt']);
		});

		it('answers a repeated completion with the same file, counting it once', async () => {
			const ticket = await startUploadOrFail(ana, 'relatório.pdf', SAMPLE_FILES.pdf.length);

			await testApp.storage.postToStorage(ticket, SAMPLE_FILES.pdf);

			const first = fileSchema.parse((await completeUpload(ana, ticket.uploadId)).json());
			const again = await completeUpload(ana, ticket.uploadId);

			expect(again.statusCode).toBe(200);
			expect(fileSchema.parse(again.json())).toEqual(first);
			expect((await readUsage(ana)).usedBytes).toBe(SAMPLE_FILES.pdf.length);
		});
	});

	describe('a file whose content does not match its name', () => {
		it.each([
			['an executable named .pdf', 'programa.pdf', SAMPLE_FILES.executable],
			['a PNG named .jpg', 'foto.jpg', SAMPLE_FILES.png],
			['a PNG named .txt', 'imagem.txt', SAMPLE_FILES.png],
			['text with a NUL byte', 'binario.txt', SAMPLE_FILES.textWithNul],
			['invalid UTF-8', 'quebrado.csv', SAMPLE_FILES.invalidUtf8],
			['a Word file named .zip', 'contrato.zip', SAMPLE_FILES.docx],
			['a PDF named .mp4', 'filme.mp4', SAMPLE_FILES.pdf],
		])('refuses %s and gives everything back', async (_case, name, bytes) => {
			const response = await uploadFile(ana, name, bytes);

			expect(response.statusCode).toBe(422);
			expect(errorCodeOf(response)).toBe('file_content_rejected');
			expect(await listRoot(ana)).toEqual([]);
			expect(await readUsage(ana)).toEqual(NO_USAGE);
		});

		it('deletes the rejected bytes from storage and frees the name', async () => {
			const ticket = await startUploadOrFail(ana, 'programa.pdf', SAMPLE_FILES.executable.length);
			const storageKey = await storageKeyOf(ticket.uploadId);

			await testApp.storage.postToStorage(ticket, SAMPLE_FILES.executable);
			await completeUpload(ana, ticket.uploadId);

			expect(await testApp.storage.listKeys(`pending/${storageKey}`)).toEqual([]);
			expect(await testApp.storage.readPublished(storageKey)).toBeNull();
			await uploadFileOrFail(ana, 'programa.pdf', SAMPLE_FILES.pdf);
		});
	});

	describe('before the file reaches storage', () => {
		it.each(['pagina.html', 'imagem.svg', 'script.js', 'programa.exe', 'sem-extensao'])(
			'refuses the name %s',
			async (name) => {
				const response = await startUpload(ana, name, 10);

				expect(response.statusCode).toBe(400);
				expect(errorCodeOf(response)).toBe('file_type_not_allowed');
				expect(await readUsage(ana)).toEqual(NO_USAGE);
			},
		);

		it.each([
			['over the limit', MAX_FILE_SIZE_BYTES + 1],
			['of zero bytes', 0],
		])('refuses a declared size %s', async (_case, sizeBytes) => {
			const response = await startUpload(ana, 'arquivo.pdf', sizeBytes);

			expect(errorCodeOf(response)).toBe('validation_failed');
		});

		it('gets a file of another size than the declared one refused by the storage itself', async () => {
			const ticket = await startUploadOrFail(ana, 'relatório.pdf', 10);
			const status = await testApp.storage.postToStorage(ticket, SAMPLE_FILES.pdf);

			expect(status).toBeGreaterThanOrEqual(400);
		});

		it('answers upload_not_received when completing before sending, and keeps the upload pending', async () => {
			const ticket = await startUploadOrFail(ana, 'relatório.pdf', SAMPLE_FILES.pdf.length);
			const early = await completeUpload(ana, ticket.uploadId);

			expect(early.statusCode).toBe(409);
			expect(errorCodeOf(early)).toBe('upload_not_received');
			await testApp.storage.postToStorage(ticket, SAMPLE_FILES.pdf);
			expect((await completeUpload(ana, ticket.uploadId)).statusCode).toBe(200);
		});

		it('refuses a name already taken in the folder, a folder name included', async () => {
			await testApp.app.inject({
				method: 'POST',
				url: API_PATHS.folders,
				headers: { ...SAME_ORIGIN, cookie: ana.cookie },
				payload: { parentId: ana.rootFolderId, name: 'notas.txt' },
			});

			const response = await startUpload(ana, 'NOTAS.txt', 10);

			expect(errorCodeOf(response)).toBe('name_conflict');
			expect((await readUsage(ana)).reservedBytes).toBe(0);
		});
	});

	describe('discarding an upload', () => {
		function discardUpload(person: Person, uploadId: string): Promise<LightMyRequestResponse> {
			const url = fillPath(API_PATHS.upload, { uploadId });

			return testApp.app.inject({ method: 'DELETE', url, headers: { ...SAME_ORIGIN, cookie: person.cookie } });
		}

		it('gives the name, the slot and the bytes back, and deletes what reached storage', async () => {
			const ticket = await startUploadOrFail(ana, 'relatório.pdf', SAMPLE_FILES.pdf.length);
			const storageKey = await storageKeyOf(ticket.uploadId);

			await testApp.storage.postToStorage(ticket, SAMPLE_FILES.pdf);

			expect((await discardUpload(ana, ticket.uploadId)).statusCode).toBe(204);
			expect(await readUsage(ana)).toEqual(NO_USAGE);
			expect(await testApp.storage.listKeys(`pending/${storageKey}`)).toEqual([]);
			expect((await completeUpload(ana, ticket.uploadId)).statusCode).toBe(404);
			await uploadFileOrFail(ana, 'relatório.pdf', SAMPLE_FILES.pdf);
		});

		it('answers 404 for a completed upload, which stays a file, and for someone else upload', async () => {
			const bruno = await signInPerson('bruno@example.com');
			const file = await uploadFileOrFail(ana, 'relatório.pdf', SAMPLE_FILES.pdf);
			const pending = await startUploadOrFail(ana, 'outro.pdf', SAMPLE_FILES.pdf.length);

			expect((await discardUpload(ana, file.id)).statusCode).toBe(404);
			expect((await discardUpload(bruno, pending.uploadId)).statusCode).toBe(404);
			expect(await listRoot(ana)).toEqual(['file:relatório.pdf']);
			expect((await readUsage(ana)).reservedBytes).toBe(SAMPLE_FILES.pdf.length);
		});
	});

	describe('limits', () => {
		it('refuses an upload that does not fit in the quota, and accepts one that does', async () => {
			await setUsage(ana, { usedBytes: USER_QUOTA_BYTES - 10 });

			const tooBig = await startUpload(ana, 'a.txt', 11);
			const fits = await startUpload(ana, 'b.txt', 10);

			expect(tooBig.statusCode).toBe(409);
			expect(errorCodeOf(tooBig)).toBe('quota_exceeded');
			expect(fits.statusCode).toBe(201);
		});

		it('refuses an upload past what the whole service may hold, and accepts one that fits', async () => {
			const carla = await signInPerson('carla@example.com');

			await setUsage(carla, { usedBytes: STORAGE_BUDGET_BYTES - 10 });

			const tooBig = await startUpload(ana, 'a.txt', 11);
			const fits = await startUpload(ana, 'b.txt', 10);

			expect(tooBig.statusCode).toBe(503);
			expect(errorCodeOf(tooBig)).toBe('storage_budget_spent');
			expect(fits.statusCode).toBe(201);
		});

		it('lets only one of two owners take the last bytes of the service at once', async () => {
			const bruno = await signInPerson('bruno@example.com');
			const carla = await signInPerson('carla@example.com');

			await setUsage(carla, { usedBytes: STORAGE_BUDGET_BYTES - 10 });

			const responses = await Promise.all([startUpload(ana, 'a.txt', 10), startUpload(bruno, 'b.txt', 10)]);
			const statusCodes = responses.map((response) => response.statusCode).toSorted((first, second) => first - second);

			expect(statusCodes).toEqual([201, 503]);
		});

		it('counts pending uploads in the quota, so two parallel ones cannot both take the last bytes', async () => {
			await setUsage(ana, { usedBytes: USER_QUOTA_BYTES - 10 });

			const responses = await Promise.all([startUpload(ana, 'a.txt', 10), startUpload(ana, 'b.txt', 10)]);
			const statusCodes = responses.map((response) => response.statusCode).toSorted((first, second) => first - second);

			expect(statusCodes).toEqual([201, 409]);
		});

		it('gives the slot and the bytes back when the parent folder is not theirs', async () => {
			const bruno = await signInPerson('bruno@example.com');

			expect((await startUpload(ana, 'a.txt', 10, bruno.rootFolderId)).statusCode).toBe(404);
			expect(await readUsage(ana)).toEqual({ itemCount: 0, usedBytes: 0, reservedBytes: 0 });
		});

		it('refuses an upload once the account has the maximum number of items', async () => {
			await setUsage(ana, { itemCount: MAX_ITEMS_PER_USER });

			expect(errorCodeOf(await startUpload(ana, 'a.txt', 10))).toBe('item_limit_reached');
		});

		it('frees what an abandoned upload held when the next one starts', async () => {
			const abandoned = await startUploadOrFail(ana, 'esquecido.txt', 100);

			await testApp.database.pool.query(
				`update nodes set upload_expires_at = now() - interval '2 hours' where id = $1`,
				[abandoned.uploadId],
			);
			await startUploadOrFail(ana, 'novo.txt', 10);

			expect(await readUsage(ana)).toEqual({ itemCount: 1, usedBytes: 0, reservedBytes: 10 });
			expect((await completeUpload(ana, abandoned.uploadId)).statusCode).toBe(404);
		});

		it('keeps an upload that only just expired, in case its transfer is still running', async () => {
			const recent = await startUploadOrFail(ana, 'recente.txt', 100);

			await testApp.database.pool.query(
				`update nodes set upload_expires_at = now() - interval '5 minutes' where id = $1`,
				[recent.uploadId],
			);
			await startUploadOrFail(ana, 'novo.txt', 10);

			expect((await readUsage(ana)).reservedBytes).toBe(110);
		});

		it('limits how many uploads a person starts per minute', async () => {
			for (let index = 0; index < UPLOAD_RATE_LIMIT; index += 1) {
				expect((await startUpload(ana, `arquivo-${index}.txt`, 1)).statusCode).toBe(201);
			}

			const response = await startUpload(ana, 'um-a-mais.txt', 1);

			expect(response.statusCode).toBe(429);
			expect(errorCodeOf(response)).toBe('rate_limited');
		});
	});

	describe('renaming and moving a file', () => {
		function patchNode(nodeId: string, payload: Record<string, string>): Promise<LightMyRequestResponse> {
			const headers = { ...SAME_ORIGIN, cookie: ana.cookie };

			return testApp.app.inject({ method: 'PATCH', url: fillPath(API_PATHS.node, { nodeId }), headers, payload });
		}

		it('renames a file to another extension of the same type', async () => {
			const file = await uploadFileOrFail(ana, 'foto.jpg', SAMPLE_FILES.jpeg);
			const renamed = await patchNode(file.id, { name: 'foto.jpeg' });

			expect(fileSchema.parse(renamed.json()).name).toBe('foto.jpeg');
		});

		it.each(['foto.exe', 'foto.png', 'foto'])('refuses to rename a jpeg to %s', async (name) => {
			const file = await uploadFileOrFail(ana, 'foto.jpg', SAMPLE_FILES.jpeg);
			const response = await patchNode(file.id, { name });

			expect(response.statusCode).toBe(400);
			expect(errorCodeOf(response)).toBe('file_type_not_allowed');
		});

		it('moves a file into a folder, but not into another file', async () => {
			const file = await uploadFileOrFail(ana, 'foto.jpg', SAMPLE_FILES.jpeg);
			const other = await uploadFileOrFail(ana, 'outra.jpg', SAMPLE_FILES.jpeg);
			const folderResponse = await testApp.app.inject({
				method: 'POST',
				url: API_PATHS.folders,
				headers: { ...SAME_ORIGIN, cookie: ana.cookie },
				payload: { parentId: ana.rootFolderId, name: 'Fotos' },
			});
			const folderId = String(folderResponse.json().id);

			expect(fileSchema.parse((await patchNode(file.id, { parentId: folderId })).json()).parentId).toBe(folderId);
			expect((await patchNode(other.id, { parentId: file.id })).statusCode).toBe(404);
		});

		it('cannot reach a pending upload', async () => {
			const ticket = await startUploadOrFail(ana, 'pendente.txt', 10);

			expect((await patchNode(ticket.uploadId, { name: 'outro.txt' })).statusCode).toBe(404);
		});
	});

	describe('download links', () => {
		function getDownload(person: Person, fileId: string): Promise<LightMyRequestResponse> {
			return testApp.app.inject({
				method: 'GET',
				url: fillPath(API_PATHS.fileDownload, { fileId }),
				headers: { cookie: person.cookie },
			});
		}

		it('downloads the exact bytes, as an attachment with the original name and the checked type', async () => {
			const file = await uploadFileOrFail(ana, 'relatório final.pdf', SAMPLE_FILES.pdf);
			const link = downloadLinkSchema.parse((await getDownload(ana, file.id)).json());
			const download = await fetch(link.url);
			const secondsLeft = (new Date(link.expiresAt).getTime() - Date.now()) / 1000;

			expect(download.status).toBe(200);
			expect(download.headers.get('content-type')).toBe('application/pdf');
			expect(download.headers.get('content-disposition')).toBe(
				`attachment; filename="relatorio final.pdf"; filename*=UTF-8''relat%C3%B3rio%20final.pdf`,
			);
			expect(new Uint8Array(await download.arrayBuffer())).toEqual(SAMPLE_FILES.pdf);
			expect(secondsLeft).toBeGreaterThan(240);
			expect(secondsLeft).toBeLessThanOrEqual(300);
		});

		it('answers 404 for a folder, a pending upload and someone else file', async () => {
			const bruno = await signInPerson('bruno@example.com');
			const file = await uploadFileOrFail(ana, 'relatório.pdf', SAMPLE_FILES.pdf);
			const pending = await startUploadOrFail(ana, 'pendente.txt', 10);

			expect((await getDownload(ana, ana.rootFolderId)).statusCode).toBe(404);
			expect((await getDownload(ana, pending.uploadId)).statusCode).toBe(404);
			expect((await getDownload(bruno, file.id)).statusCode).toBe(404);
		});
	});

	describe('image links', () => {
		function getImage(person: Person, fileId: string): Promise<LightMyRequestResponse> {
			return testApp.app.inject({
				method: 'GET',
				url: fillPath(API_PATHS.fileImage, { fileId }),
				headers: { cookie: person.cookie },
			});
		}

		it('gives the link a thumbnail or the viewer draws an image from', async () => {
			const photo = await uploadFileOrFail(ana, 'praia.png', SAMPLE_FILES.png);
			const link = downloadLinkSchema.parse((await getImage(ana, photo.id)).json());
			const image = await fetch(link.url);

			expect(image.status).toBe(200);
			expect(new Uint8Array(await image.arrayBuffer())).toEqual(SAMPLE_FILES.png);
		});

		// Its limit is looser than the downloads': it must never be a way around them for other files.
		it('answers 404 for a file that is not an image, a folder and someone else image', async () => {
			const bruno = await signInPerson('bruno@example.com');
			const photo = await uploadFileOrFail(ana, 'praia.png', SAMPLE_FILES.png);
			const report = await uploadFileOrFail(ana, 'relatório.pdf', SAMPLE_FILES.pdf);

			expect((await getImage(ana, report.id)).statusCode).toBe(404);
			expect((await getImage(ana, ana.rootFolderId)).statusCode).toBe(404);
			expect((await getImage(bruno, photo.id)).statusCode).toBe(404);
		});
	});

	describe('for another person', () => {
		it('cannot upload into, or complete an upload of, someone else', async () => {
			const bruno = await signInPerson('bruno@example.com');
			const ticket = await startUploadOrFail(ana, 'relatório.pdf', SAMPLE_FILES.pdf.length);

			await testApp.storage.postToStorage(ticket, SAMPLE_FILES.pdf);

			expect((await startUpload(bruno, 'intruso.txt', 10, ana.rootFolderId)).statusCode).toBe(404);
			expect((await completeUpload(bruno, ticket.uploadId)).statusCode).toBe(404);
			expect((await completeUpload(ana, ticket.uploadId)).statusCode).toBe(200);
		});
	});

	describe('when the name is taken', () => {
		let actions: ApiActions;

		beforeEach(() => {
			actions = createApiActions(testApp);
		});

		it('keeps both, the new file under the first free "name (n)"', async () => {
			await actions.uploadFile(ana, ana.rootFolderId, 'contrato.pdf', SAMPLE_FILES.pdf);
			await actions.uploadFile(ana, ana.rootFolderId, 'contrato (2).pdf', SAMPLE_FILES.pdf);

			const kept = await actions.uploadFile(ana, ana.rootFolderId, 'Contrato.pdf', SAMPLE_FILES.pdf, 'keepBoth');

			expect(kept.name).toBe('Contrato (3).pdf');
			expect(await actions.listNames(ana, ana.rootFolderId)).toEqual([
				'file:contrato (2).pdf',
				'file:Contrato (3).pdf',
				'file:contrato.pdf',
			]);
		});

		it('replaces the content of a file, which keeps its id and nothing goes to the trash', async () => {
			const old = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', SAMPLE_FILES.text);
			const replacement = await actions.uploadFile(ana, ana.rootFolderId, 'Notas.txt', SAMPLE_FILES.text, 'replace');
			const trash = trashPageSchema.parse((await actions.send(ana, 'GET', API_PATHS.trash)).json());

			expect(replacement.id).toBe(old.id);
			expect(replacement.name).toBe('notas.txt');
			expect(await actions.listNames(ana, ana.rootFolderId)).toEqual(['file:notas.txt']);
			expect(trash.items).toEqual([]);
		});

		it('refuses a replacement when the file changed after it started, and gives everything back', async () => {
			const lateBytes = new TextEncoder().encode('versão de outra aba\n');
			const old = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', SAMPLE_FILES.text);
			const payload = {
				parentId: ana.rootFolderId,
				name: 'notas.txt',
				sizeBytes: lateBytes.length,
				onConflict: 'replace',
			};
			const late = uploadTicketSchema.parse((await actions.send(ana, 'POST', API_PATHS.uploads, payload)).json());
			const lateKey = await storageKeyOf(late.uploadId);

			await testApp.storage.postToStorage(late, lateBytes);

			const meanwhile = await actions.uploadFile(ana, ana.rootFolderId, 'notas.txt', SAMPLE_FILES.text, 'replace');
			const usageBefore = await readUsage(ana);
			const response = await completeUpload(ana, late.uploadId);

			expect(response.statusCode).toBe(409);
			expect(errorCodeOf(response)).toBe('version_conflict');
			expect(meanwhile.id).toBe(old.id);
			expect(await storageKeyOf(old.id)).toBe(await storageKeyOf(meanwhile.id));
			expect(await testApp.storage.readPublished(lateKey)).toBeNull();
			expect(await readUsage(ana)).toEqual({ ...usageBefore, itemCount: usageBefore.itemCount - 1, reservedBytes: 0 });
		});

		it('never replaces a folder, and still refuses by default', async () => {
			await actions.createFolder(ana, ana.rootFolderId, 'relatorio.pdf');

			for (const onConflict of ['replace', 'fail'] as const) {
				const payload = {
					parentId: ana.rootFolderId,
					name: 'relatorio.pdf',
					sizeBytes: SAMPLE_FILES.pdf.length,
					onConflict,
				};
				const response = await actions.send(ana, 'POST', API_PATHS.uploads, payload);

				expect(response.statusCode).toBe(409);
				expect(errorCodeOf(response)).toBe('name_conflict');
			}

			expect(await readUsage(ana)).toEqual({ itemCount: 1, usedBytes: 0, reservedBytes: 0 });
		});
	});
});
