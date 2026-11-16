import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	deleteAccountRequestSchema,
	endedSessionsSchema,
	folderSchema,
	HTTP_STATUS,
	meResponseSchema,
	pageQuerySchema,
	securityEventPageSchema,
	sessionLabelRequestSchema,
	sessionListSchema,
	sessionParamsSchema,
	signOutResponseSchema,
	startWithSamplesRequestSchema,
	usageResponseSchema,
	type DeleteAccountRequest,
	type EndedSessions,
	type FolderDto,
	type MeResponse,
	type SecurityEventPage,
	type SessionList,
	type SignOutResponse,
	type UsageResponse,
} from '@archeion/shared';

import type { DeleteAccount } from '../../../application/account/deleteAccount';
import type { EndOtherSessions } from '../../../application/account/endOtherSessions';
import type { EndSession } from '../../../application/account/endSession';
import type { GetUsage } from '../../../application/account/getUsage';
import type { LabelSession } from '../../../application/account/labelSession';
import type { ListSecurityEvents } from '../../../application/account/listSecurityEvents';
import type { ListSessions } from '../../../application/account/listSessions';
import type { StartWithSamples } from '../../../application/account/startWithSamples';
import type { IdentityProvider } from '../../../application/auth/identityProvider';
import type { SignOutEverywhere } from '../../../application/auth/signOut';
import { isDemoAccount } from '../../../domain/users/demoAccount';
import { CLEAR_COOKIE_OPTIONS, SESSION_COOKIE } from '../cookies';
import { toFolderDto } from '../nodeDto';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser, getSessionToken, requireRecentSignIn } from '../session';

export type SessionRoutesOptions = {
	readonly identityProvider: IdentityProvider;
	readonly signOutEverywhere: SignOutEverywhere;
	readonly getUsage: GetUsage;
	readonly isAssistantAvailable: boolean;
	readonly acceptsDownloadOnlyFiles: boolean;
	readonly deleteAccount: DeleteAccount;
	readonly listSessions: ListSessions;
	readonly endSession: EndSession;
	readonly labelSession: LabelSession;
	readonly endOtherSessions: EndOtherSessions;
	readonly listSecurityEvents: ListSecurityEvents;
	readonly startWithSamples: StartWithSamples;
};

type DeleteAccountRoute = { Body: DeleteAccountRequest };
type SamplesRoute = { Body: z.output<typeof startWithSamplesRequestSchema> };
type SessionRoute = { Params: z.output<typeof sessionParamsSchema> };
type LabelSessionRoute = SessionRoute & { Body: z.output<typeof sessionLabelRequestSchema> };
type SecurityEventsRoute = { Querystring: z.output<typeof pageQuerySchema> };

/**
 * Routes about the signed-in person. Registered inside a session scope.
 */
export async function sessionRoutes(app: FastifyInstance, options: SessionRoutesOptions): Promise<void> {
	app.get(API_PATHS.me, { schema: { response: { 200: meResponseSchema } } }, handleMe);
	app.get(API_PATHS.meUsage, { schema: { response: { 200: usageResponseSchema } } }, handleUsage);
	app.post(API_PATHS.signOutEverywhere, { schema: { response: { 200: signOutResponseSchema } } }, handleSignOutEverywhere);
	app.get(API_PATHS.meSessions, { schema: { response: { 200: sessionListSchema } } }, handleSessions);
	app.delete<SessionRoute>(API_PATHS.meSession, { schema: { params: sessionParamsSchema } }, handleEndSession);
	app.patch<LabelSessionRoute>(API_PATHS.meSession, { schema: { params: sessionParamsSchema, body: sessionLabelRequestSchema } }, handleLabelSession);
	app.delete(API_PATHS.meOtherSessions, { schema: { response: { 200: endedSessionsSchema } } }, handleEndOtherSessions);
	app.get<SecurityEventsRoute>(
		API_PATHS.meSecurityEvents,
		{ schema: { querystring: pageQuerySchema, response: { 200: securityEventPageSchema } } },
		handleSecurityEvents,
	);
	app.post<SamplesRoute>(
		API_PATHS.meSamples,
		{
			schema: { body: startWithSamplesRequestSchema, response: { [HTTP_STATUS.created]: folderSchema } },
			config: { rateLimit: RATE_LIMITS.samples },
		},
		handleSamples,
	);
	app.delete<DeleteAccountRoute>(
		API_PATHS.me,
		{ schema: { body: deleteAccountRequestSchema, response: { 200: signOutResponseSchema } } },
		handleDeleteAccount,
	);

	async function handleMe(request: FastifyRequest): Promise<MeResponse> {
		const user = getCurrentUser(request);

		const { isAssistantAvailable, acceptsDownloadOnlyFiles } = options;
		const { id, email, rootFolderId } = user;

		return { id, email, rootFolderId, isAssistantAvailable, acceptsDownloadOnlyFiles, isDemo: isDemoAccount(user) };
	}

	async function handleUsage(request: FastifyRequest): Promise<UsageResponse> {
		const usage = await options.getUsage(getCurrentUser(request).id);

		return { ...usage, byContentType: [...usage.byContentType] };
	}

	async function handleSignOutEverywhere(request: FastifyRequest, reply: FastifyReply): Promise<SignOutResponse> {
		const user = getCurrentUser(request);

		requireRecentSignIn(request);
		await options.signOutEverywhere({ userId: user.id, requestId: request.id });
		reply.clearCookie(SESSION_COOKIE, CLEAR_COOKIE_OPTIONS);

		return { logoutUrl: (await options.identityProvider.buildLogoutUrl())?.href ?? null };
	}

	// The provider's own session ends too, or the next visit would sign the same person straight into
	// a new, empty account.
	async function handleDeleteAccount(request: FastifyRequest<DeleteAccountRoute>, reply: FastifyReply): Promise<SignOutResponse> {
		requireRecentSignIn(request);
		await options.deleteAccount({ user: getCurrentUser(request), confirmation: request.body.confirmation, requestId: request.id });
		reply.clearCookie(SESSION_COOKIE, CLEAR_COOKIE_OPTIONS);

		return { logoutUrl: (await options.identityProvider.buildLogoutUrl())?.href ?? null };
	}

	async function handleSessions(request: FastifyRequest): Promise<SessionList> {
		const currentToken = getSessionToken(request);
		const listed = await options.listSessions({ ownerId: getCurrentUser(request).id, currentToken });

		return {
			items: listed.map((session) => ({
				id: session.id,
				createdAt: session.createdAt.toISOString(),
				lastSeenAt: session.lastSeenAt.toISOString(),
				isCurrent: session.isCurrent,
				label: session.label,
			})),
		};
	}

	async function handleEndSession(request: FastifyRequest<SessionRoute>, reply: FastifyReply): Promise<void> {
		await options.endSession({ ownerId: getCurrentUser(request).id, sessionId: request.params.sessionId, requestId: request.id });
		reply.code(HTTP_STATUS.noContent);
	}

	async function handleLabelSession(request: FastifyRequest<LabelSessionRoute>, reply: FastifyReply): Promise<void> {
		await options.labelSession({ ownerId: getCurrentUser(request).id, sessionId: request.params.sessionId, label: request.body.label });
		reply.code(HTTP_STATUS.noContent);
	}

	async function handleEndOtherSessions(request: FastifyRequest): Promise<EndedSessions> {
		const input = { ownerId: getCurrentUser(request).id, currentToken: getSessionToken(request), requestId: request.id };

		return { ended: await options.endOtherSessions(input) };
	}

	async function handleSecurityEvents(request: FastifyRequest<SecurityEventsRoute>): Promise<SecurityEventPage> {
		const { cursor, limit } = request.query;
		const page = await options.listSecurityEvents({ ownerId: getCurrentUser(request).id, cursor, limit });

		return {
			items: page.items.map((event) => ({ id: event.id, action: event.action, occurredAt: event.occurredAt.toISOString() })),
			nextCursor: page.nextCursor,
		};
	}

	async function handleSamples(request: FastifyRequest<SamplesRoute>, reply: FastifyReply): Promise<FolderDto> {
		const { id: ownerId, rootFolderId } = getCurrentUser(request);
		const folder = await options.startWithSamples({ ownerId, rootFolderId, folderName: request.body.folderName, requestId: request.id });

		reply.code(HTTP_STATUS.created);

		return toFolderDto(folder);
	}
}
