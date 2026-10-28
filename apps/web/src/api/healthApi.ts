import { API_PATHS, healthResponseSchema, type HealthResponse } from '@archeion/shared';

import { getJson, type ApiResult } from './client';

export function getHealth(): Promise<ApiResult<HealthResponse>> {
	return getJson(API_PATHS.health, healthResponseSchema);
}
