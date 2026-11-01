import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	albumLinkListSchema,
	albumLinkParamsSchema,
	API_PATHS,
	collectionParamsSchema,
	createAlbumLinkRequestSchema,
	createdAlbumLinkSchema,
	type AlbumLinkDto,
	type CreatedAlbumLink,
} from '@archeion/shared';

import type { AlbumLink } from '../../../application/albums/albumLinkRepository';
import type { ManageAlbumLinks } from '../../../application/albums/manageAlbumLinks';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser } from '../session';

export type AlbumRoutesOptions = {
	readonly manageAlbumLinks: ManageAlbumLinks;
};

type CreateRoute = { Params: z.output<typeof collectionParamsSchema>; Body: z.output<typeof createAlbumLinkRequestSchema> };
type ListRoute = { Params: z.output<typeof collectionParamsSchema> };
type RevokeRoute = { Params: z.output<typeof albumLinkParamsSchema> };

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

/**
 * The links that share a collection as an album: make one (its token in the answer, once), list the
 * working ones, revoke one. Registered inside a session scope.
 */
export async function albumRoutes(app: FastifyInstance, options: AlbumRoutesOptions): Promise<void> {
	const createSchema = { params: collectionParamsSchema, body: createAlbumLinkRequestSchema, response: { [HTTP_CREATED]: createdAlbumLinkSchema } };
	const listSchema = { params: collectionParamsSchema, response: { 200: albumLinkListSchema } };

	app.post<CreateRoute>(API_PATHS.collectionAlbumLinks, { schema: createSchema, config: { rateLimit: RATE_LIMITS.createShareLink } }, handleCreate);
	app.get<ListRoute>(API_PATHS.collectionAlbumLinks, { schema: listSchema }, handleList);
	app.post<RevokeRoute>(API_PATHS.albumLinkRevoke, { schema: { params: albumLinkParamsSchema } }, handleRevoke);

	async function handleCreate(request: FastifyRequest<CreateRoute>, reply: FastifyReply): Promise<CreatedAlbumLink> {
		const { id: ownerId } = getCurrentUser(request);
		const { expiresInSeconds, password } = request.body;
		const input = { ownerId, collectionId: request.params.collectionId, expiresInSeconds, password, requestId: request.id };
		const created = await options.manageAlbumLinks.create(input);

		reply.code(HTTP_CREATED);

		return { link: toAlbumLinkDto(created.link), token: created.token };
	}

	async function handleList(request: FastifyRequest<ListRoute>): Promise<z.output<typeof albumLinkListSchema>> {
		const { id: ownerId } = getCurrentUser(request);
		const links = await options.manageAlbumLinks.list({ ownerId, collectionId: request.params.collectionId });

		return { items: links.map(toAlbumLinkDto) };
	}

	async function handleRevoke(request: FastifyRequest<RevokeRoute>, reply: FastifyReply): Promise<FastifyReply> {
		const { id: ownerId } = getCurrentUser(request);

		await options.manageAlbumLinks.revoke({ ownerId, linkId: request.params.linkId, requestId: request.id });

		return reply.code(HTTP_NO_CONTENT).send();
	}
}

function toAlbumLinkDto(link: AlbumLink): AlbumLinkDto {
	return {
		id: link.id,
		expiresAt: link.expiresAt.toISOString(),
		createdAt: link.createdAt.toISOString(),
		hasPassword: link.hasPassword,
		accessCount: link.accessCount,
		lastAccessedAt: link.lastAccessedAt?.toISOString() ?? null,
	};
}
