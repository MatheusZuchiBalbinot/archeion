import type { z } from 'zod';

import { errorResponseSchema, type ErrorCode } from '@archeion/shared';

// The API's own codes, plus the two failures that never reach it or never come back readable.
export type ApiErrorCode = ErrorCode | 'network_error' | 'invalid_response';

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiErrorCode };

const JSON_HEADERS = { accept: 'application/json' } as const;

/**
 * GETs a JSON resource and parses it at the boundary. Never throws: every failure is an `ApiResult`.
 */
export async function getJson<T>(path: string, schema: z.ZodType<T>): Promise<ApiResult<T>> {
	const response = await fetchOrNull(path);

	if (response === null) {
		return { ok: false, error: 'network_error' };
	}

	const body = await readJsonOrNull(response);

	if (!response.ok) {
		return { ok: false, error: readErrorCode(body) };
	}

	const parsed = schema.safeParse(body);

	if (!parsed.success) {
		return { ok: false, error: 'invalid_response' };
	}

	return { ok: true, data: parsed.data };
}

async function fetchOrNull(path: string): Promise<Response | null> {
	try {
		return await fetch(path, { headers: JSON_HEADERS });
	} catch {
		// fetch only rejects when no answer arrived (offline, DNS, aborted); the caller reports network_error.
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

function readErrorCode(body: unknown): ApiErrorCode {
	const parsed = errorResponseSchema.safeParse(body);

	return parsed.success ? parsed.data.error.code : 'invalid_response';
}
