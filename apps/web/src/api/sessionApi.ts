import {
	API_PATHS,
	meResponseSchema,
	signOutResponseSchema,
	usageResponseSchema,
	type DeleteAccountRequest,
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

// The account's email typed again; the answer says where to end the provider's session too.
export function deleteAccount(request: DeleteAccountRequest): Promise<ApiResult<SignOutResponse>> {
	return requestJson({ method: 'DELETE', path: API_PATHS.me, schema: signOutResponseSchema, body: request });
}
