import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import { API_PATHS, publicShareSchema, shareTokenParamsSchema, type PublicShare } from '@archeion/shared';

import type { ResolvePublicShare } from '../../../application/shares/resolvePublicShare';
import { RATE_LIMITS } from '../rateLimits';

export type PublicShareRoutesOptions = {
	readonly resolvePublicShare: ResolvePublicShare;
};

type PublicShareRoute = { Params: z.output<typeof shareTokenParamsSchema> };

/**
 * `GET /api/public/shares/:token`, the one route anyone may call without a session. Any failure
 * is the same 404, and the limiter counts per IP: guessing tokens gets nowhere fast. The token
 * never reaches the logs, which only carry the route template.
 */
export async function publicShareRoutes(app: FastifyInstance, options: PublicShareRoutesOptions): Promise<void> {
	const schema = { params: shareTokenParamsSchema, response: { 200: publicShareSchema } };

	app.get<PublicShareRoute>(API_PATHS.publicShare, { schema, config: { rateLimit: RATE_LIMITS.publicShare } }, handleResolve);

	async function handleResolve(request: FastifyRequest<PublicShareRoute>): Promise<PublicShare> {
		const { file, download } = await options.resolvePublicShare(request.params.token);

		return {
			name: file.name,
			sizeBytes: file.sizeBytes,
			contentType: file.contentType,
			download: { url: download.url, expiresAt: download.expiresAt.toISOString() },
		};
	}
}
