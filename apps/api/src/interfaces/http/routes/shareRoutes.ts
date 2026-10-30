import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	createdShareLinkSchema,
	createShareLinkRequestSchema,
	fileParamsSchema,
	shareLinkListSchema,
	shareLinkParamsSchema,
	type CreatedShareLink,
	type ShareLinkDto,
} from '@archeion/shared';

import type { CreateShareLink, CreateShareLinkInput } from '../../../application/shares/createShareLink';
import type { ListShareLinks } from '../../../application/shares/listShareLinks';
import type { RevokeShareLink } from '../../../application/shares/revokeShareLink';
import type { ShareLink } from '../../../application/shares/shareLinkRepository';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser } from '../session';

export type ShareRoutesOptions = {
	readonly createShareLink: CreateShareLink;
	readonly listShareLinks: ListShareLinks;
	readonly revokeShareLink: RevokeShareLink;
};

type CreateRoute = { Params: z.output<typeof fileParamsSchema>; Body: z.output<typeof createShareLinkRequestSchema> };
type ListRoute = { Params: z.output<typeof fileParamsSchema> };
type RevokeRoute = { Params: z.output<typeof shareLinkParamsSchema> };

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

/**
 * The share links of the signed-in person's files. Registered inside a session scope.
 */
export async function shareRoutes(app: FastifyInstance, options: ShareRoutesOptions): Promise<void> {
	const createSchema = { params: fileParamsSchema, body: createShareLinkRequestSchema, response: { [HTTP_CREATED]: createdShareLinkSchema } };
	const listSchema = { params: fileParamsSchema, response: { 200: shareLinkListSchema } };

	app.post<CreateRoute>(API_PATHS.fileShareLinks, { schema: createSchema, config: { rateLimit: RATE_LIMITS.createShareLink } }, handleCreate);
	app.get<ListRoute>(API_PATHS.fileShareLinks, { schema: listSchema }, handleList);
	app.post<RevokeRoute>(API_PATHS.shareLinkRevoke, { schema: { params: shareLinkParamsSchema } }, handleRevoke);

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

		reply.code(HTTP_CREATED);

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

		return reply.code(HTTP_NO_CONTENT).send();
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
