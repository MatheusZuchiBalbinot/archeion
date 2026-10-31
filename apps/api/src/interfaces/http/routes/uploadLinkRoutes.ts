import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	createdUploadLinkSchema,
	createUploadLinkRequestSchema,
	folderParamsSchema,
	uploadLinkListSchema,
	uploadLinkParamsSchema,
	type CreatedUploadLink,
	type UploadLinkDto,
} from '@archeion/shared';

import type { CreateUploadLink } from '../../../application/uploadLinks/createUploadLink';
import type { ListUploadLinks, RevokeUploadLink } from '../../../application/uploadLinks/manageUploadLinks';
import type { UploadLink } from '../../../application/uploadLinks/uploadLinkRepository';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser } from '../session';

export type UploadLinkRoutesOptions = {
	readonly createUploadLink: CreateUploadLink;
	readonly listUploadLinks: ListUploadLinks;
	readonly revokeUploadLink: RevokeUploadLink;
};

type FolderRoute = { Params: z.output<typeof folderParamsSchema> };
type CreateRoute = FolderRoute & { Body: z.output<typeof createUploadLinkRequestSchema> };
type RevokeRoute = { Params: z.output<typeof uploadLinkParamsSchema> };

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

/**
 * The owner's side of upload links: make one for a folder (its token shown once), list the ones
 * still taking files, revoke one. Registered inside a session scope.
 */
export async function uploadLinkRoutes(app: FastifyInstance, options: UploadLinkRoutesOptions): Promise<void> {
	const listSchema = { params: folderParamsSchema, response: { 200: uploadLinkListSchema } };
	const createSchema = { params: folderParamsSchema, body: createUploadLinkRequestSchema, response: { [HTTP_CREATED]: createdUploadLinkSchema } };

	app.get<FolderRoute>(API_PATHS.folderUploadLinks, { schema: listSchema }, handleList);
	app.post<CreateRoute>(API_PATHS.folderUploadLinks, { schema: createSchema, config: { rateLimit: RATE_LIMITS.createUploadLink } }, handleCreate);
	app.post<RevokeRoute>(API_PATHS.uploadLinkRevoke, { schema: { params: uploadLinkParamsSchema } }, handleRevoke);

	async function handleList(request: FastifyRequest<FolderRoute>): Promise<{ items: UploadLinkDto[] }> {
		const { id: ownerId } = getCurrentUser(request);
		const links = await options.listUploadLinks({ ownerId, folderId: request.params.folderId });

		return { items: links.map(toUploadLinkDto) };
	}

	async function handleCreate(request: FastifyRequest<CreateRoute>, reply: FastifyReply): Promise<CreatedUploadLink> {
		const { id: ownerId } = getCurrentUser(request);
		const { expiresInSeconds, password, maxFiles } = request.body;
		const createInput = { ownerId, folderId: request.params.folderId, expiresInSeconds, password, maxFiles, requestId: request.id };
		const created = await options.createUploadLink(createInput);

		reply.code(HTTP_CREATED);

		return { link: toUploadLinkDto(created.link), token: created.token };
	}

	async function handleRevoke(request: FastifyRequest<RevokeRoute>, reply: FastifyReply): Promise<FastifyReply> {
		const { id: ownerId } = getCurrentUser(request);

		await options.revokeUploadLink({ ownerId, linkId: request.params.linkId, requestId: request.id });

		return reply.code(HTTP_NO_CONTENT).send();
	}
}

function toUploadLinkDto(link: UploadLink): UploadLinkDto {
	return {
		id: link.id,
		folderId: link.folderId,
		createdAt: link.createdAt.toISOString(),
		expiresAt: link.expiresAt.toISOString(),
		hasPassword: link.hasPassword,
		maxFiles: link.maxFiles,
		filesReceived: link.filesReceived,
	};
}
