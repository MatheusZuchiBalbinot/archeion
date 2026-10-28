import { API_PATHS, meResponseSchema, signOutResponseSchema, type MeResponse, type SignOutResponse } from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from './client';

export function getMe(): Promise<ApiResult<MeResponse>> {
	return getJson(API_PATHS.me, meResponseSchema);
}

export function signOut(): Promise<ApiResult<SignOutResponse>> {
	return requestJson({ method: 'POST', path: API_PATHS.signOut, schema: signOutResponseSchema });
}

export function signOutEverywhere(): Promise<ApiResult<SignOutResponse>> {
	return requestJson({ method: 'POST', path: API_PATHS.signOutEverywhere, schema: signOutResponseSchema });
}
