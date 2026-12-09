import type { z } from 'zod';

import { errorResponseSchema, MIME_TYPE, MS_PER_SECOND } from '@archeion/shared';

import { API_ERROR_CODE } from '@/constants/archeion';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';

// `details` is what some errors carry for the client to act on, such as the conflicts of a restore;
// `retryAfterMs`, how long a busy server asked to wait (its Retry-After).
export type ApiResult<T> = { ok: true; data: T } | ApiFailure;

export type ApiRequest<T> = {
	readonly method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
	readonly path: string;
	readonly schema: z.ZodType<T>;
	readonly body?: unknown;
	readonly query?: QueryParams;
	readonly signal?: AbortSignal;
};

// A parameter left null is left out of the address, so an unset filter needs no spread at each call.
export type QueryParams = Readonly<Record<string, string | null>>;

export type ApiFailure = { ok: false; error: ApiErrorCode; details?: unknown; retryAfterMs?: number };

// Told the path of the request that found the session gone.
type UnauthorizedListener = (path: string) => void;

const ACCEPT_JSON = { accept: MIME_TYPE.json } as const;
// Whoever needs to know that a request found the session gone (expired, or ended elsewhere).
const unauthorizedListeners = new Set<UnauthorizedListener>();
const SEND_JSON = { ...ACCEPT_JSON, 'content-type': MIME_TYPE.json } as const;

export type StreamRequest<T> = {
	readonly path: string;
	readonly body: unknown;
	// Each event's shape: anything else ends the stream as invalid_response.
	readonly schema: z.ZodType<T>;
};

/**
 * Never throws: every failure is an `ApiResult`. The session travels in its cookie, and the browser adds the `Origin`
 * the API checks.
 */
export async function requestJson<T>(request: ApiRequest<T>): Promise<ApiResult<T>> {
	const response = await fetchOrNull(request);

	if (response === null) {
		return { ok: false, error: 'network_error' };
	}

	const body = await readJsonOrNull(response);

	if (!response.ok) {
		const failure = readError(body, response.headers);

		if (failure.error === API_ERROR_CODE.unauthorized) {
			notifyUnauthorized(request.path);
		}

		return failure;
	}

	const parsed = request.schema.safeParse(body);

	if (!parsed.success) {
		return { ok: false, error: 'invalid_response' };
	}

	return { ok: true, data: parsed.data };
}

// What ends each server-sent event, and what starts the one line of it the API writes.
const EVENT_SEPARATOR = '\n\n';
const DATA_PREFIX = 'data: ';
// A line the server sends only to keep the connection open: no event, skipped.
const COMMENT_PREFIX = ':';

/**
 * A refusal before the stream began (a bad request, the session gone) is a failure like any request's; a stream cut off
 * is network_error, and an event of another shape is invalid_response. Never throws.
 */
export async function streamEvents<T>(
	request: StreamRequest<T>,
	onEvent: (event: T) => void,
): Promise<ApiResult<null>> {
	const response = await fetchOrNull({
		method: 'POST',
		path: request.path,
		schema: request.schema,
		body: request.body,
	});

	if (response === null) {
		return { ok: false, error: 'network_error' };
	}

	if (!response.ok) {
		const failure = readError(await readJsonOrNull(response), response.headers);

		if (failure.error === API_ERROR_CODE.unauthorized) {
			notifyUnauthorized(request.path);
		}

		return failure;
	}

	if (response.body === null) {
		return { ok: false, error: 'invalid_response' };
	}

	return readEvents(response.body, request.schema, onEvent);
}

export function onUnauthorized(listener: UnauthorizedListener): () => void {
	unauthorizedListeners.add(listener);

	return () => {
		unauthorizedListeners.delete(listener);
	};
}

export function getJson<T>(path: string, schema: z.ZodType<T>, query?: QueryParams): Promise<ApiResult<T>> {
	return requestJson({ method: 'GET', path, schema, query });
}

function notifyUnauthorized(path: string): void {
	for (const listener of unauthorizedListeners) {
		listener(path);
	}
}

async function fetchOrNull<T>(request: ApiRequest<T>): Promise<Response | null> {
	const hasBody = request.body !== undefined;
	const url = buildUrl(request.path, request.query);

	try {
		return await fetch(url, {
			method: request.method,
			headers: hasBody ? SEND_JSON : ACCEPT_JSON,
			body: hasBody ? JSON.stringify(request.body) : undefined,
			signal: request.signal,
		});
	} catch {
		// fetch only rejects when no answer arrived (offline, DNS, aborted); the caller reports network_error.
		return null;
	}
}

function buildUrl(path: string, query: QueryParams | undefined): string {
	const present = Object.entries(query ?? {}).filter((entry): entry is [string, string] => entry[1] !== null);

	if (present.length === 0) {
		return path;
	}

	return `${path}?${new URLSearchParams(present).toString()}`;
}

async function readEvents<T>(
	body: ReadableStream<Uint8Array>,
	schema: z.ZodType<T>,
	onEvent: (event: T) => void,
): Promise<ApiResult<null>> {
	try {
		return await deliverEvents(eventChunksOf(body), schema, onEvent);
	} catch {
		// The connection dropped mid-stream: what came before was already handed on.
		return { ok: false, error: 'network_error' };
	}
}

async function* eventChunksOf(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
	const reader = body.getReader();
	// One decoder for the whole stream: a character split across two pieces is joined, not mangled.
	const decoder = new TextDecoder();
	let pending = '';

	for (;;) {
		const { done, value } = await reader.read();

		if (done) {
			return;
		}

		const chunks = (pending + decoder.decode(value, { stream: true })).split(EVENT_SEPARATOR);

		// The last piece may be an event still arriving: it waits for the rest.
		pending = chunks.pop() ?? '';
		yield* chunks.filter((piece) => !piece.startsWith(COMMENT_PREFIX));
	}
}

async function deliverEvents<T>(
	chunks: AsyncIterable<string>,
	schema: z.ZodType<T>,
	onEvent: (event: T) => void,
): Promise<ApiResult<null>> {
	for await (const chunk of chunks) {
		const parsed = schema.safeParse(eventDataOf(chunk));

		if (!parsed.success) {
			return { ok: false, error: 'invalid_response' };
		}

		onEvent(parsed.data);
	}

	return { ok: true, data: null };
}

// The JSON of one event's `data:` line; null for anything else, which no event schema accepts.
function eventDataOf(chunk: string): unknown {
	if (!chunk.startsWith(DATA_PREFIX)) {
		return null;
	}

	try {
		return JSON.parse(chunk.slice(DATA_PREFIX.length));
	} catch {
		// Not JSON: reported as invalid_response by the caller.
		return null;
	}
}

async function readJsonOrNull(response: Response): Promise<unknown> {
	try {
		return await response.json();
	} catch {
		// A body that is not JSON (a proxy's HTML error page) is reported as invalid_response by the caller.
		return null;
	}
}

function readError(body: unknown, headers: Headers): ApiFailure {
	const parsed = errorResponseSchema.safeParse(body);

	if (!parsed.success) {
		return { ok: false, error: 'invalid_response' };
	}

	const failure: ApiFailure = { ok: false, error: parsed.data.error.code, details: parsed.data.error.details };
	const retryAfterMs = readRetryAfterMs(headers);

	return retryAfterMs === undefined ? failure : { ...failure, retryAfterMs };
}

// Only the seconds form: the API never sends a date.
function readRetryAfterMs(headers: Headers): number | undefined {
	const header = headers.get('retry-after');
	const seconds = Number(header);
	const isSeconds = header !== null && header.trim() !== '' && Number.isFinite(seconds) && seconds >= 0;

	if (!isSeconds) {
		return undefined;
	}

	return seconds * MS_PER_SECOND;
}
