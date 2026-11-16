import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	createdFolderLinkSchema,
	createFolderLinkRequestSchema,
	folderLinkListSchema,
	folderLinkParamsSchema,
	folderParamsSchema,
	HTTP_STATUS,
	type CreatedFolderLink,
	type FolderLinkDto,
} from '@archeion/shared';

import type { FolderLink } from '../../../application/folderLinks/folderLinkRepository';
import type { ManageFolderLinks } from '../../../application/folderLinks/manageFolderLinks';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser } from '../session';

export type FolderLinkRoutesOptions = {
	readonly manageFolderLinks: ManageFolderLinks;
};

type FolderRoute = { Params: z.output<typeof folderParamsSchema> };
type CreateRoute = FolderRoute & { Body: z.output<typeof createFolderLinkRequestSchema> };
type RevokeRoute = { Params: z.output<typeof folderLinkParamsSchema> };

/**
 * The links that open a folder to look through and download from: make one (its token in the
 * answer, once), list the working ones, revoke one. Registered inside a session scope.
 */
export async function folderLinkRoutes(app: FastifyInstance, options: FolderLinkRoutesOptions): Promise<void> {
	const createSchema = {
		params: folderParamsSchema,
		body: createFolderLinkRequestSchema,
		response: { [HTTP_STATUS.created]: createdFolderLinkSchema },
	};
	const listSchema = { params: folderParamsSchema, response: { 200: folderLinkListSchema } };

	app.post<CreateRoute>(API_PATHS.folderFolderLinks, { schema: createSchema, config: { rateLimit: RATE_LIMITS.createFolderLink } }, handleCreate);
	app.get<FolderRoute>(API_PATHS.folderFolderLinks, { schema: listSchema }, handleList);
	app.post<RevokeRoute>(API_PATHS.folderLinkRevoke, { schema: { params: folderLinkParamsSchema } }, handleRevoke);

	async function handleCreate(request: FastifyRequest<CreateRoute>, reply: FastifyReply): Promise<CreatedFolderLink> {
		const { id: ownerId } = getCurrentUser(request);
		const { expiresInSeconds, password } = request.body;
		const input = { ownerId, folderId: request.params.folderId, expiresInSeconds, password, requestId: request.id };
		const created = await options.manageFolderLinks.create(input);

		reply.code(HTTP_STATUS.created);

		return { link: toFolderLinkDto(created.link), token: created.token };
	}

	async function handleList(request: FastifyRequest<FolderRoute>): Promise<z.output<typeof folderLinkListSchema>> {
		const { id: ownerId } = getCurrentUser(request);
		const links = await options.manageFolderLinks.list({ ownerId, folderId: request.params.folderId });

		return { items: links.map(toFolderLinkDto) };
	}

	async function handleRevoke(request: FastifyRequest<RevokeRoute>, reply: FastifyReply): Promise<FastifyReply> {
		const { id: ownerId } = getCurrentUser(request);

		await options.manageFolderLinks.revoke({ ownerId, linkId: request.params.linkId, requestId: request.id });

		return reply.code(HTTP_STATUS.noContent).send();
	}
}

function toFolderLinkDto(link: FolderLink): FolderLinkDto {
	return {
		id: link.id,
		folderId: link.folderId,
		createdAt: link.createdAt.toISOString(),
		expiresAt: link.expiresAt.toISOString(),
		hasPassword: link.hasPassword,
		accessCount: link.accessCount,
		lastAccessedAt: link.lastAccessedAt?.toISOString() ?? null,
	};
}
