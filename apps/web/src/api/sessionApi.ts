import { z } from 'zod';

import {
	API_PATHS,
	fillApiPath,
	folderSchema,
	meResponseSchema,
	securityEventPageSchema,
	sessionListSchema,
	signOutResponseSchema,
	usageResponseSchema,
	type DeleteAccountRequest,
	type FolderDto,
	type MeResponse,
	type SecurityEventPage,
	type SessionList,
	type SignOutResponse,
	type StartWithSamplesRequest,
	type UsageResponse,
} from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from '@/api/client';

const noContentSchema = z.null();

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

export function listSessions(): Promise<ApiResult<SessionList>> {
	return getJson(API_PATHS.meSessions, sessionListSchema);
}

export function endSession(sessionId: string): Promise<ApiResult<null>> {
	return requestJson({ method: 'DELETE', path: fillApiPath(API_PATHS.meSession, { sessionId }), schema: noContentSchema });
}

export function listSecurityEvents(cursor: string | null): Promise<ApiResult<SecurityEventPage>> {
	return getJson(API_PATHS.meSecurityEvents, securityEventPageSchema, cursor === null ? undefined : { cursor });
}

// The sample drive, in a folder of its own with the given name.
export function startWithSamples(request: StartWithSamplesRequest): Promise<ApiResult<FolderDto>> {
	return requestJson({ method: 'POST', path: API_PATHS.meSamples, schema: folderSchema, body: request });
}
