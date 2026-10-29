import type { z } from 'zod';

import { errorResponseSchema, type ErrorCode } from '@archeion/shared';

// The API's own codes, plus the failures that never reach it, never come back readable, or come
// from the storage a file is sent to directly.
export type ApiErrorCode = ErrorCode | 'network_error' | 'invalid_response' | 'storage_rejected';

// `details` is what some errors carry for the client to act on, such as the conflicts of a restore.
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiErrorCode; details?: unknown };

export type ApiRequest<T> = {
	readonly method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
	readonly path: string;
	readonly schema: z.ZodType<T>;
	readonly body?: unknown;
	readonly query?: Readonly<Record<string, string>>;
};

const ACCEPT_JSON = { accept: 'application/json' } as const;
const SEND_JSON = { ...ACCEPT_JSON, 'content-type': 'application/json' } as const;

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
		return readError(body);
	}

	const parsed = request.schema.safeParse(body);

	if (!parsed.success) {
		return { ok: false, error: 'invalid_response' };
	}

	return { ok: true, data: parsed.data };
}

export function getJson<T>(path: string, schema: z.ZodType<T>, query?: Readonly<Record<string, string>>): Promise<ApiResult<T>> {
	return requestJson({ method: 'GET', path, schema, query });
}

async function fetchOrNull<T>(request: ApiRequest<T>): Promise<Response | null> {
	const hasBody = request.body !== undefined;
	const init: RequestInit = {
		method: request.method,
		headers: hasBody ? SEND_JSON : ACCEPT_JSON,
		body: hasBody ? JSON.stringify(request.body) : undefined,
	};
	const url = buildUrl(request.path, request.query);

	try {
		return await fetch(url, init);
	} catch {
		// fetch only rejects when no answer arrived (offline, DNS, aborted); the caller reports network_error.
		return null;
	}
}

function buildUrl(path: string, query: Readonly<Record<string, string>> | undefined): string {
	if (query === undefined) {
		return path;
	}

	return `${path}?${new URLSearchParams(query).toString()}`;
}

async function readJsonOrNull(response: Response): Promise<unknown> {
	try {
		return await response.json();
	} catch {
		// A body that is not JSON (a proxy's HTML error page) is reported as invalid_response by the caller.
		return null;
	}
}

function readError(body: unknown): { ok: false; error: ApiErrorCode; details?: unknown } {
	const parsed = errorResponseSchema.safeParse(body);

	if (!parsed.success) {
		return { ok: false, error: 'invalid_response' };
	}

	return { ok: false, error: parsed.data.error.code, details: parsed.data.error.details };
}
