import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	albumAccessRequestSchema,
	albumAccessSchema,
	API_PATHS,
	publicAlbumSchema,
	shareTokenParamsSchema,
	type AlbumAccess,
	type PublicAlbum,
} from '@archeion/shared';

import type { DescribeAlbum } from '../../../application/albums/describeAlbum';
import type { OpenAlbum } from '../../../application/albums/openAlbum';
import { RATE_LIMITS, type LinkPasswordGuard } from '../rateLimits';

export type PublicAlbumServices = {
	readonly describeAlbum: DescribeAlbum;
	readonly openAlbum: OpenAlbum;
};

export type PublicAlbumRoutesOptions = PublicAlbumServices & {
	readonly guardLinkPassword: LinkPasswordGuard;
};

type PublicAlbumRoute = { Params: z.output<typeof shareTokenParamsSchema> };
type AlbumAccessRoute = PublicAlbumRoute & { Body: z.output<typeof albumAccessRequestSchema> };

/**
 * An album for anyone holding its link, without a session: `GET` says its name, or only that it asks
 * for a password, `POST .../access` opens it (the password in the body, never in the address). The
 * same limiters and the same single 404 as a shared file; the token never reaches the logs.
 */
export async function publicAlbumRoutes(app: FastifyInstance, options: PublicAlbumRoutesOptions): Promise<void> {
	const describeSchema = { params: shareTokenParamsSchema, response: { 200: publicAlbumSchema } };
	const accessSchema = { params: shareTokenParamsSchema, body: albumAccessRequestSchema, response: { 200: albumAccessSchema } };

	app.get<PublicAlbumRoute>(API_PATHS.publicAlbum, { schema: describeSchema, config: { rateLimit: RATE_LIMITS.publicShare } }, handleDescribe);
	app.post<AlbumAccessRoute>(API_PATHS.publicAlbumAccess, { schema: accessSchema, config: { rateLimit: RATE_LIMITS.shareAccess } }, handleAccess);

	async function handleDescribe(request: FastifyRequest<PublicAlbumRoute>): Promise<PublicAlbum> {
		const album = await options.describeAlbum(request.params.token);

		if (album.requiresPassword) {
			return { requiresPassword: true };
		}

		return { name: album.name, requiresPassword: false };
	}

	async function handleAccess(request: FastifyRequest<AlbumAccessRoute>): Promise<AlbumAccess> {
		const openInput = { token: request.params.token, password: request.body.password };
		const album = await options.guardLinkPassword(request, request.params.token, () => options.openAlbum(openInput));
		const files = album.files.map(({ file, url }) => ({
			id: file.id,
			name: file.name,
			sizeBytes: file.sizeBytes,
			contentType: file.contentType,
			url,
		}));

		return { name: album.name, description: album.description, coverId: album.coverId, files, expiresAt: album.expiresAt.toISOString() };
	}
}
