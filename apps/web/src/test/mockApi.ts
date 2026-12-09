import { vi } from 'vitest';

import {
	fileSchema,
	folderSchema,
	meResponseSchema,
	MIME_TYPE,
	nodeIdSchema,
	type FileDto,
	type FolderDto,
	type MeResponse,
} from '@archeion/shared';

export type MockRequest = {
	readonly method: string;
	readonly path: string;
	readonly query: URLSearchParams;
	readonly body: unknown;
};

export type MockResponse = {
	readonly status: number;
	readonly body: unknown;
	// Sent as it is instead of as JSON: a file's text or bytes from storage.
	readonly raw?: string | Uint8Array<ArrayBuffer>;
};

// Keyed by "METHOD /path", without the query string.
export type MockRoutes = Readonly<Record<string, (request: MockRequest) => MockResponse>>;

export type MockApi = {
	readonly requests: ReadonlyArray<MockRequest>;
};

export const ROOT_FOLDER_ID = nodeIdSchema.parse('01900000-0000-7000-8000-000000000001');
export const ANA: MeResponse = meResponseSchema.parse({
	id: '01900000-0000-7000-8000-0000000000aa',
	email: 'ana@example.com',
	rootFolderId: ROOT_FOLDER_ID,
	isAssistantAvailable: true,
	acceptsDownloadOnlyFiles: false,
	isDemo: false,
});

const FIXED_DATE = '2026-10-28T12:00:00.000Z';
const HTTP_NO_CONTENT = 204;

/**
 * Answers `fetch` like the API would, route by route; anything unmocked gets the API's 404.
 * Vitest restores the spy after each test.
 */
export function mockApi(routes: MockRoutes): MockApi {
	const requests: MockRequest[] = [];

	vi.spyOn(globalThis, 'fetch').mockImplementation(answer);

	async function answer(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
		const url = new URL(urlOf(input), 'http://localhost');
		const method = init?.method ?? 'GET';
		const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
		const request = { method, path: url.pathname, query: url.searchParams, body };
		const route = routes[`${method} ${url.pathname}`];
		const response = route === undefined ? errorResponse(404, 'not_found') : route(request);

		requests.push(request);

		return new Response(bodyOf(response), { status: response.status });
	}

	return { requests };
}

/**
 * Holds every request of the method, as a slow API would, until the function given back is called.
 * Goes after `mockApi`, whose answers it hands on.
 */
export function holdRequests(method: string): () => void {
	const fetchSpy = vi.mocked(globalThis.fetch);
	const answer = fetchSpy.getMockImplementation();
	const { promise: released, resolve: release } = Promise.withResolvers<void>();

	if (answer === undefined) {
		throw new Error('holdRequests goes after mockApi');
	}

	fetchSpy.mockImplementation(async (input, init) => {
		if ((init?.method ?? 'GET') === method) {
			await released;
		}

		return answer(input, init);
	});

	return () => release();
}

export function errorResponse(status: number, code: string): MockResponse {
	return { status, body: { error: { code, message: code } } };
}

export function okResponse(body: unknown): MockResponse {
	return { status: 200, body };
}

// What a streaming route answers: one server-sent event per item, as the API writes them.
export function eventStreamResponse(events: ReadonlyArray<object>): MockResponse {
	return rawResponse(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(''));
}

// What the storage answers for a file: its content, not JSON.
export function rawResponse(content: string | Uint8Array<ArrayBuffer>): MockResponse {
	return { status: 200, body: null, raw: content };
}

export function folder(id: string, parentId: string | null, name: string): FolderDto {
	return folderSchema.parse({
		kind: 'folder',
		id,
		parentId,
		name,
		createdAt: FIXED_DATE,
		updatedAt: FIXED_DATE,
		isStarred: false,
		color: null,
	});
}

export function file(id: string, parentId: string, name: string, sizeBytes: number): FileDto {
	const contentType = MIME_TYPE.octetStream;

	return fileSchema.parse({
		kind: 'file',
		id,
		parentId,
		name,
		sizeBytes,
		contentType,
		createdAt: FIXED_DATE,
		updatedAt: FIXED_DATE,
		isStarred: false,
	});
}

// A 204 carries no body, as the real API sends it; a Response refuses one anyway.
function bodyOf(response: MockResponse): string | Uint8Array<ArrayBuffer> | null {
	if (response.status === HTTP_NO_CONTENT) {
		return null;
	}

	return response.raw ?? JSON.stringify(response.body);
}

function urlOf(input: RequestInfo | URL): string {
	if (typeof input === 'string') {
		return input;
	}

	return input instanceof URL ? input.href : input.url;
}
