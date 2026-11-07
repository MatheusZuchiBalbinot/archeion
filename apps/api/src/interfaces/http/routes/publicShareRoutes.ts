import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	publicShareSchema,
	shareAccessRequestSchema,
	shareAccessSchema,
	shareDetailsSchema,
	shareTokenParamsSchema,
	type PublicShare,
	type ShareAccess,
	type ShareDetails,
} from '@archeion/shared';

import type { GrantShareAccess } from '../../../application/shares/grantShareAccess';
import type { ResolvePublicShare } from '../../../application/shares/resolvePublicShare';
import type { UnlockPublicShare } from '../../../application/shares/unlockPublicShare';
import type { StoredFile } from '../../../domain/nodes/node';
import { RATE_LIMITS, type LinkPasswordGuard } from '../rateLimits';

export type PublicShareServices = {
	readonly resolvePublicShare: ResolvePublicShare;
	readonly grantShareAccess: GrantShareAccess;
	readonly unlockPublicShare: UnlockPublicShare;
};

export type PublicShareRoutesOptions = PublicShareServices & {
	readonly guardLinkPassword: LinkPasswordGuard;
};

type PublicShareRoute = { Params: z.output<typeof shareTokenParamsSchema> };

type ShareAccessRoute = PublicShareRoute & { Body: z.output<typeof shareAccessRequestSchema> };

/**
 * The routes anyone may call without a session. `GET /api/public/shares/:token` says what the link
 * holds, or only that it asks for a password; `POST .../unlock` tells what it holds for the right
 * password, without counting an access; `POST .../access` hands it out. The password, when there is
 * one, goes in the body, never in the address. Any failure but a wrong password is the same 404, and the limiters count per IP:
 * guessing tokens or passwords gets nowhere fast. The token never reaches the logs, which only
 * carry the route template.
 */
export async function publicShareRoutes(app: FastifyInstance, options: PublicShareRoutesOptions): Promise<void> {
	const resolveSchema = { params: shareTokenParamsSchema, response: { 200: publicShareSchema } };
	const accessSchema = { params: shareTokenParamsSchema, body: shareAccessRequestSchema, response: { 200: shareAccessSchema } };
	const unlockSchema = { params: shareTokenParamsSchema, body: shareAccessRequestSchema, response: { 200: shareDetailsSchema } };

	app.get<PublicShareRoute>(API_PATHS.publicShare, { schema: resolveSchema, config: { rateLimit: RATE_LIMITS.publicShare } }, handleResolve);
	app.post<ShareAccessRoute>(API_PATHS.publicShareAccess, { schema: accessSchema, config: { rateLimit: RATE_LIMITS.shareAccess } }, handleAccess);
	app.post<ShareAccessRoute>(API_PATHS.publicShareUnlock, { schema: unlockSchema, config: { rateLimit: RATE_LIMITS.linkUnlock } }, handleUnlock);

	async function handleResolve(request: FastifyRequest<PublicShareRoute>): Promise<PublicShare> {
		const { file, requiresPassword } = await options.resolvePublicShare(request.params.token);

		if (requiresPassword) {
			return { requiresPassword: true };
		}

		return { ...detailsOf(file), requiresPassword: false };
	}

	async function handleUnlock(request: FastifyRequest<ShareAccessRoute>): Promise<ShareDetails> {
		const unlockInput = { token: request.params.token, password: request.body.password };
		const file = await options.guardLinkPassword(request, request.params.token, () => options.unlockPublicShare(unlockInput));

		return detailsOf(file);
	}

	async function handleAccess(request: FastifyRequest<ShareAccessRoute>): Promise<ShareAccess> {
		const accessInput = { token: request.params.token, password: request.body.password };
		const { download } = await options.guardLinkPassword(request, request.params.token, () => options.grantShareAccess(accessInput));

		return { download: { url: download.url, expiresAt: download.expiresAt.toISOString() } };
	}
}

function detailsOf(file: StoredFile): ShareDetails {
	return { name: file.name, sizeBytes: file.sizeBytes, contentType: file.contentType };
}
