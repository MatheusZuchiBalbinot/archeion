import {
	API_PATHS,
	meResponseSchema,
	signOutResponseSchema,
	usageResponseSchema,
	type MeResponse,
	type SignOutResponse,
	type UsageResponse,
} from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from '@/api/client';

export function getMe(): Promise<ApiResult<MeResponse>> {
	return getJson(API_PATHS.me, meResponseSchema);
}

export function getUsage(): Promise<ApiResult<UsageResponse>> {
	return getJson(API_PATHS.meUsage, usageResponseSchema);
}

export function signOut(): Promise<ApiResult<SignOutResponse>> {
	return requestJson({ method: 'POST', path: API_PATHS.signOut, schema: signOutResponseSchema });
}

export function signOutEverywhere(): Promise<ApiResult<SignOutResponse>> {
	return requestJson({ method: 'POST', path: API_PATHS.signOutEverywhere, schema: signOutResponseSchema });
}
