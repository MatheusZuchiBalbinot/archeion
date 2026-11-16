import { z } from 'zod';

import {
	API_PATHS,
	demoAvailabilitySchema,
	endedSessionsSchema,
	fillPath,
	folderSchema,
	meResponseSchema,
	securityEventPageSchema,
	sessionListSchema,
	signOutResponseSchema,
	usageResponseSchema,
	type DeleteAccountRequest,
	type DemoAvailability,
	type EndedSessions,
	type FolderDto,
	type MeResponse,
	type SecurityEventPage,
	type SessionId,
	type SessionLabelRequest,
	type SessionList,
	type SignOutResponse,
	type StartWithSamplesRequest,
	type UsageResponse,
} from '@archeion/shared';

import { apiQuery } from '@/api/apiQuery';
import { getJson, requestJson, type ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';

// Who is signed in: the session guard and every page read it. Once its tries run out, the guard's
// "Try again" asks again, not each part of the page that mounts with the failure: those parts mount
// only when the question is settled, so asking on mount would loop.
export const meQuery = { ...apiQuery(QUERY_KEYS.me, getMe), retryOnMount: false };

export const usageQuery = apiQuery(QUERY_KEYS.usage, getUsage);

export const sessionsQuery = apiQuery(QUERY_KEYS.sessions, listSessions);

export const demoAvailabilityQuery = apiQuery(QUERY_KEYS.demo, getDemoAvailability);

const noContentSchema = z.null();

export function getMe(): Promise<ApiResult<MeResponse>> {
	return getJson(API_PATHS.me, meResponseSchema);
}

export function getDemoAvailability(): Promise<ApiResult<DemoAvailability>> {
	return getJson(API_PATHS.demo, demoAvailabilitySchema);
}

// A session in the shared demonstration account, set as the cookie: the next `getMe` is its.
export function startDemo(): Promise<ApiResult<null>> {
	return requestJson({ method: 'POST', path: API_PATHS.demo, schema: noContentSchema });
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

export function endSession(sessionId: SessionId): Promise<ApiResult<null>> {
	return requestJson({ method: 'DELETE', path: fillPath(API_PATHS.meSession, { sessionId }), schema: noContentSchema });
}

// A name for one of the person's sessions, or null to take it away.
export function labelSession(sessionId: SessionId, request: SessionLabelRequest): Promise<ApiResult<null>> {
	return requestJson({ method: 'PATCH', path: fillPath(API_PATHS.meSession, { sessionId }), schema: noContentSchema, body: request });
}

// Every other session of the person; this one stays.
export function endOtherSessions(): Promise<ApiResult<EndedSessions>> {
	return requestJson({ method: 'DELETE', path: API_PATHS.meOtherSessions, schema: endedSessionsSchema });
}

export function listSecurityEvents(cursor: string | null): Promise<ApiResult<SecurityEventPage>> {
	return getJson(API_PATHS.meSecurityEvents, securityEventPageSchema, cursor === null ? undefined : { cursor });
}

// The sample drive, in a folder of its own with the given name.
export function startWithSamples(request: StartWithSamplesRequest): Promise<ApiResult<FolderDto>> {
	return requestJson({ method: 'POST', path: API_PATHS.meSamples, schema: folderSchema, body: request });
}
