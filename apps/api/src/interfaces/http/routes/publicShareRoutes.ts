import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	publicShareSchema,
	shareAccessRequestSchema,
	shareAccessSchema,
	shareTokenParamsSchema,
	type PublicShare,
	type ShareAccess,
} from '@archeion/shared';

import type { GrantShareAccess } from '../../../application/shares/grantShareAccess';
import type { ResolvePublicShare } from '../../../application/shares/resolvePublicShare';
import { RATE_LIMITS, type LinkPasswordGuard } from '../rateLimits';

export type PublicShareServices = {
	readonly resolvePublicShare: ResolvePublicShare;
	readonly grantShareAccess: GrantShareAccess;
};

export type PublicShareRoutesOptions = PublicShareServices & {
	readonly guardLinkPassword: LinkPasswordGuard;
};

type PublicShareRoute = { Params: z.output<typeof shareTokenParamsSchema> };

type ShareAccessRoute = PublicShareRoute & { Body: z.output<typeof shareAccessRequestSchema> };

/**
 * The routes anyone may call without a session. `GET /api/public/shares/:token` says what the link
 * holds; `POST .../access` hands it out (the password, when there is one, goes in the body, never
 * in the address). Any failure but a wrong password is the same 404, and the limiters count per IP:
 * guessing tokens or passwords gets nowhere fast. The token never reaches the logs, which only
 * carry the route template.
 */
export async function publicShareRoutes(app: FastifyInstance, options: PublicShareRoutesOptions): Promise<void> {
	const resolveSchema = { params: shareTokenParamsSchema, response: { 200: publicShareSchema } };
	const accessSchema = { params: shareTokenParamsSchema, body: shareAccessRequestSchema, response: { 200: shareAccessSchema } };

	app.get<PublicShareRoute>(API_PATHS.publicShare, { schema: resolveSchema, config: { rateLimit: RATE_LIMITS.publicShare } }, handleResolve);
	app.post<ShareAccessRoute>(API_PATHS.publicShareAccess, { schema: accessSchema, config: { rateLimit: RATE_LIMITS.shareAccess } }, handleAccess);

	async function handleResolve(request: FastifyRequest<PublicShareRoute>): Promise<PublicShare> {
		const { file, requiresPassword } = await options.resolvePublicShare(request.params.token);

		return { name: file.name, sizeBytes: file.sizeBytes, contentType: file.contentType, requiresPassword };
	}

	async function handleAccess(request: FastifyRequest<ShareAccessRoute>): Promise<ShareAccess> {
		const accessInput = { token: request.params.token, password: request.body.password };
		const { download } = await options.guardLinkPassword(request, request.params.token, () => options.grantShareAccess(accessInput));

		return { download: { url: download.url, expiresAt: download.expiresAt.toISOString() } };
	}
}
