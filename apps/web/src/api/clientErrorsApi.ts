import { z } from 'zod';

import { API_PATHS, MAX_CLIENT_ERROR_MESSAGE } from '@archeion/shared';

import { requestJson, type ApiResult } from '@/api/client';

const noContentSchema = z.null();

/** Cut to what it takes. Never the address: it can carry a link's token. */
export function reportClientError(message: string): Promise<ApiResult<null>> {
	const report = { message: message.slice(0, MAX_CLIENT_ERROR_MESSAGE) };

	return requestJson({ method: 'POST', path: API_PATHS.clientErrors, schema: noContentSchema, body: report });
}
