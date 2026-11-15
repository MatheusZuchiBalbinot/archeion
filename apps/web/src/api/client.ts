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

type ApiFailure = { ok: false; error: ApiErrorCode; details?: unknown; retryAfterMs?: number };

// Told the path of the request that found the session gone.
type UnauthorizedListener = (path: string) => void;

const ACCEPT_JSON = { accept: MIME_TYPE.json } as const;
// Whoever needs to know that a request found the session gone (expired, or ended elsewhere).
const unauthorizedListeners = new Set<UnauthorizedListener>();
const SEND_JSON = { ...ACCEPT_JSON, 'content-type': MIME_TYPE.json } as const;

/**
 * Calls the API and parses the answer at the boundary. Never throws: every failure is an `ApiResult`.
 * The session travels in its cookie, and the browser adds the `Origin` the API checks.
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

/**
 * Tells `listener` whenever any request finds the session gone. Returns the way to stop listening.
 */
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
	const init: RequestInit = {
		method: request.method,
		headers: hasBody ? SEND_JSON : ACCEPT_JSON,
		body: hasBody ? JSON.stringify(request.body) : undefined,
		signal: request.signal,
	};
	const url = buildUrl(request.path, request.query);

	try {
		return await fetch(url, init);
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
