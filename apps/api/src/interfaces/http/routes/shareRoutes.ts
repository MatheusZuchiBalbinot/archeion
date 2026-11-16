import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	activeLinksSchema,
	API_PATHS,
	createdShareLinkSchema,
	createShareLinkRequestSchema,
	extendShareLinkRequestSchema,
	fileParamsSchema,
	HTTP_STATUS,
	shareLinkListSchema,
	shareLinkParamsSchema,
	shareLinkSchema,
	type ActiveLinks,
	type CreatedShareLink,
	type ShareLinkDto,
} from '@archeion/shared';

import type { ListActiveLinks } from '../../../application/links/listActiveLinks';
import type { CreateShareLink, CreateShareLinkInput } from '../../../application/shares/createShareLink';
import type { ExtendShareLink, ExtendShareLinkInput } from '../../../application/shares/extendShareLink';
import type { ListShareLinks } from '../../../application/shares/listShareLinks';
import type { RevokeShareLink } from '../../../application/shares/revokeShareLink';
import type { ShareLink } from '../../../application/shares/shareLinkRepository';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser } from '../session';

export type ShareRoutesOptions = {
	readonly createShareLink: CreateShareLink;
	readonly listShareLinks: ListShareLinks;
	readonly revokeShareLink: RevokeShareLink;
	readonly extendShareLink: ExtendShareLink;
	readonly listActiveLinks: ListActiveLinks;
};

type CreateRoute = { Params: z.output<typeof fileParamsSchema>; Body: z.output<typeof createShareLinkRequestSchema> };
type ListRoute = { Params: z.output<typeof fileParamsSchema> };
type RevokeRoute = { Params: z.output<typeof shareLinkParamsSchema> };
type ExtendRoute = { Params: z.output<typeof shareLinkParamsSchema>; Body: z.output<typeof extendShareLinkRequestSchema> };

/**
 * The share links of the signed-in person's files. Registered inside a session scope.
 */
export async function shareRoutes(app: FastifyInstance, options: ShareRoutesOptions): Promise<void> {
	const createSchema = { params: fileParamsSchema, body: createShareLinkRequestSchema, response: { [HTTP_STATUS.created]: createdShareLinkSchema } };
	const listSchema = { params: fileParamsSchema, response: { 200: shareLinkListSchema } };

	app.post<CreateRoute>(API_PATHS.fileShareLinks, { schema: createSchema, config: { rateLimit: RATE_LIMITS.createShareLink } }, handleCreate);
	app.get<ListRoute>(API_PATHS.fileShareLinks, { schema: listSchema }, handleList);
	app.post<RevokeRoute>(API_PATHS.shareLinkRevoke, { schema: { params: shareLinkParamsSchema } }, handleRevoke);
	app.post<ExtendRoute>(
		API_PATHS.shareLinkExtend,
		{ schema: { params: shareLinkParamsSchema, body: extendShareLinkRequestSchema, response: { 200: shareLinkSchema } } },
		handleExtend,
	);
	app.get(API_PATHS.activeLinks, { schema: { response: { 200: activeLinksSchema } } }, handleActiveLinks);

	async function handleExtend(request: FastifyRequest<ExtendRoute>): Promise<ShareLinkDto> {
		const { id: ownerId } = getCurrentUser(request);
		const extendInput: ExtendShareLinkInput = {
			ownerId,
			linkId: request.params.linkId,
			expiresInSeconds: request.body.expiresInSeconds,
			requestId: request.id,
		};

		return toShareLinkDto(await options.extendShareLink(extendInput));
	}

	async function handleActiveLinks(request: FastifyRequest): Promise<ActiveLinks> {
		const links = await options.listActiveLinks(getCurrentUser(request).id);

		return {
			shares: links.shares.map((share) => ({ ...share, expiresAt: share.expiresAt.toISOString() })),
			uploadLinks: links.uploadLinks.map((link) => ({ ...link, expiresAt: link.expiresAt.toISOString() })),
			albums: links.albums.map((album) => ({ ...album, expiresAt: album.expiresAt.toISOString() })),
			folderLinks: links.folderLinks.map((link) => ({ ...link, expiresAt: link.expiresAt.toISOString() })),
		};
	}

	async function handleCreate(request: FastifyRequest<CreateRoute>, reply: FastifyReply): Promise<CreatedShareLink> {
		const { id: ownerId } = getCurrentUser(request);
		const { expiresInSeconds, password, maxAccesses } = request.body;
		const createInput: CreateShareLinkInput = {
			ownerId,
			fileId: request.params.fileId,
			expiresInSeconds,
			password,
			maxAccesses,
			requestId: request.id,
		};
		const created = await options.createShareLink(createInput);

		reply.code(HTTP_STATUS.created);

		return { link: toShareLinkDto(created.link), token: created.token };
	}

	async function handleList(request: FastifyRequest<ListRoute>): Promise<z.output<typeof shareLinkListSchema>> {
		const { id: ownerId } = getCurrentUser(request);
		const links = await options.listShareLinks({ ownerId, fileId: request.params.fileId });

		return { items: links.map(toShareLinkDto) };
	}

	async function handleRevoke(request: FastifyRequest<RevokeRoute>, reply: FastifyReply): Promise<FastifyReply> {
		const { id: ownerId } = getCurrentUser(request);

		await options.revokeShareLink({ ownerId, linkId: request.params.linkId, requestId: request.id });

		return reply.code(HTTP_STATUS.noContent).send();
	}
}

function toShareLinkDto(link: ShareLink): ShareLinkDto {
	return {
		id: link.id,
		expiresAt: link.expiresAt.toISOString(),
		createdAt: link.createdAt.toISOString(),
		hasPassword: link.hasPassword,
		maxAccesses: link.maxAccesses,
		accessCount: link.accessCount,
		lastAccessedAt: link.lastAccessedAt === null ? null : link.lastAccessedAt.toISOString(),
	};
}
