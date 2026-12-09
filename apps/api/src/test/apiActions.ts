import type { LightMyRequestResponse } from 'fastify';
import { expect } from 'vitest';

import {
	API_PATHS,
	assistantStreamEventSchema,
	errorResponseSchema,
	fileSchema,
	fillPath,
	folderSchema,
	meResponseSchema,
	nodePageSchema,
	uploadTicketSchema,
	type AssistantReply,
	type FileDto,
	type FolderDto,
	type NameConflictChoice,
} from '@archeion/shared';

import { SAME_ORIGIN, type TestApp } from './buildTestApp';

export type Person = {
	readonly id: string;
	readonly cookie: string;
	readonly rootFolderId: string;
};

export type Usage = {
	readonly itemCount: number;
	readonly usedBytes: number;
	readonly reservedBytes: number;
};

// A turn of the assistant as read off its stream: the reply, or the code of the error that ended it.
export type AssistantTurnOutcome = {
	readonly statusCode: number;
	readonly reply: AssistantReply | null;
	readonly errorCode: string | null;
};

export type ApiActions = {
	readonly signInPerson: (email: string) => Promise<Person>;
	readonly send: (
		person: Person,
		method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
		url: string,
		payload?: object,
	) => Promise<LightMyRequestResponse>;
	readonly createFolder: (person: Person, parentId: string, name: string) => Promise<FolderDto>;
	readonly uploadFile: (
		person: Person,
		parentId: string,
		name: string,
		bytes: Uint8Array,
		onConflict?: NameConflictChoice,
	) => Promise<FileDto>;
	readonly listNames: (person: Person, folderId: string) => Promise<ReadonlyArray<string>>;
	readonly readUsage: (person: Person) => Promise<Usage>;
	readonly storageKeyOf: (fileId: string) => Promise<string>;
	readonly askAssistant: (person: Person, message: string) => Promise<AssistantTurnOutcome>;
};

const STORAGE_ACCEPTED = 204;

/**
 * What the HTTP tests do over and over, through the real routes of `testApp`.
 */
export function createApiActions(testApp: TestApp): ApiActions {
	async function signInPerson(email: string): Promise<Person> {
		const cookie = await testApp.signIn(email);
		const me = meResponseSchema.parse(
			(await testApp.app.inject({ method: 'GET', url: API_PATHS.me, headers: { cookie } })).json(),
		);

		return { id: me.id, cookie, rootFolderId: me.rootFolderId };
	}

	function send(
		person: Person,
		method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
		url: string,
		payload?: object,
	): Promise<LightMyRequestResponse> {
		const headers = method === 'GET' ? { cookie: person.cookie } : { ...SAME_ORIGIN, cookie: person.cookie };

		return testApp.app.inject({ method, url, headers, payload });
	}

	async function createFolder(person: Person, parentId: string, name: string): Promise<FolderDto> {
		const response = await send(person, 'POST', API_PATHS.folders, { parentId, name });

		expect(response.statusCode).toBe(201);

		return folderSchema.parse(response.json());
	}

	async function uploadFile(
		person: Person,
		parentId: string,
		name: string,
		bytes: Uint8Array,
		onConflict: NameConflictChoice = 'fail',
	): Promise<FileDto> {
		const start = await send(person, 'POST', API_PATHS.uploads, {
			parentId,
			name,
			sizeBytes: bytes.length,
			onConflict,
		});
		const ticket = uploadTicketSchema.parse(start.json());

		expect(await testApp.storage.postToStorage(ticket, bytes)).toBe(STORAGE_ACCEPTED);

		const complete = await send(person, 'POST', fillPath(API_PATHS.uploadComplete, { uploadId: ticket.uploadId }));

		expect(complete.statusCode).toBe(200);

		return fileSchema.parse(complete.json());
	}

	// "kind:name" of each child, in listing order.
	async function listNames(person: Person, folderId: string): Promise<ReadonlyArray<string>> {
		const response = await send(person, 'GET', fillPath(API_PATHS.folderChildren, { folderId }));
		const page = nodePageSchema.parse(response.json());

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

	async function storageKeyOf(fileId: string): Promise<string> {
		const result = await testApp.database.pool.query('select storage_key from nodes where id = $1', [fileId]);

		return String(result.rows[0]?.storage_key);
	}

	async function askAssistant(person: Person, message: string): Promise<AssistantTurnOutcome> {
		const response = await send(person, 'POST', API_PATHS.assistantMessages, {
			message,
			timeZone: 'America/Sao_Paulo',
		});
		const last = response.body
			.split('\n\n')
			.filter((chunk) => chunk.startsWith('data: '))
			.map((chunk) => assistantStreamEventSchema.parse(JSON.parse(chunk.slice('data: '.length))))
			.at(-1);

		return {
			statusCode: response.statusCode,
			reply: last?.type === 'reply' ? last.reply : null,
			errorCode: last?.type === 'error' ? last.error.code : null,
		};
	}

	return { signInPerson, send, createFolder, uploadFile, listNames, readUsage, storageKeyOf, askAssistant };
}

export function errorCodeOf(response: LightMyRequestResponse): string {
	return errorResponseSchema.parse(response.json()).error.code;
}
