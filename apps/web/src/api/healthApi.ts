import { API_PATHS, healthResponseSchema, type HealthResponse } from '@archeion/shared';

import { apiQuery } from '@/api/apiQuery';
import { getJson, type ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';

export const healthQuery = apiQuery(QUERY_KEYS.health, getHealth);

export function getHealth(): Promise<ApiResult<HealthResponse>> {
	return getJson(API_PATHS.health, healthResponseSchema);
}
