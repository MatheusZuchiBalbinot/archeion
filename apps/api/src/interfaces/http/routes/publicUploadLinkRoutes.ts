import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	HTTP_STATUS,
	publicUploadCompletedSchema,
	publicUploadLinkSchema,
	publicUploadStartRequestSchema,
	uploadLinkTokenParamsSchema,
	uploadLinkUploadParamsSchema,
	uploadTicketSchema,
	type PublicUploadLink,
	type UploadTicket,
} from '@archeion/shared';

import type { CompleteLinkUpload } from '../../../application/uploadLinks/completeLinkUpload';
import type { ResolveUploadLink } from '../../../application/uploadLinks/resolveUploadLink';
import type { StartLinkUpload } from '../../../application/uploadLinks/startLinkUpload';
import { RATE_LIMITS, type LinkPasswordGuard } from '../rateLimits';

export type PublicUploadLinkServices = {
	readonly resolveUploadLink: ResolveUploadLink;
	readonly startLinkUpload: StartLinkUpload;
	readonly completeLinkUpload: CompleteLinkUpload;
};

export type PublicUploadLinkRoutesOptions = PublicUploadLinkServices & {
	readonly guardLinkPassword: LinkPasswordGuard;
};

type TokenRoute = { Params: z.output<typeof uploadLinkTokenParamsSchema> };
type StartRoute = TokenRoute & { Body: z.output<typeof publicUploadStartRequestSchema> };
type CompleteRoute = { Params: z.output<typeof uploadLinkUploadParamsSchema> };

/**
 * Sending files through an upload link, without a session: what the link is for, then the two
 * halves of each upload. Any failure but a wrong password is the same 404, the limiters count per
 * IP, and the logs carry the route template, never the token.
 */
export async function publicUploadLinkRoutes(app: FastifyInstance, options: PublicUploadLinkRoutesOptions): Promise<void> {
	const resolveSchema = { params: uploadLinkTokenParamsSchema, response: { 200: publicUploadLinkSchema } };
	const startSchema = {
		params: uploadLinkTokenParamsSchema,
		body: publicUploadStartRequestSchema,
		response: { [HTTP_STATUS.created]: uploadTicketSchema },
	};
	const completeSchema = { params: uploadLinkUploadParamsSchema, response: { 200: publicUploadCompletedSchema } };
	const uploadLimit = { rateLimit: RATE_LIMITS.publicUpload };

	app.get<TokenRoute>(API_PATHS.publicUploadLink, { schema: resolveSchema, config: { rateLimit: RATE_LIMITS.publicShare } }, handleResolve);
	app.post<StartRoute>(API_PATHS.publicUploadLinkUploads, { schema: startSchema, config: uploadLimit }, handleStart);
	app.post<CompleteRoute>(API_PATHS.publicUploadLinkComplete, { schema: completeSchema, config: uploadLimit }, handleComplete);

	async function handleResolve(request: FastifyRequest<TokenRoute>): Promise<PublicUploadLink> {
		const link = await options.resolveUploadLink(request.params.token);

		return {
			folderName: link.folderName,
			requiresPassword: link.requiresPassword,
			filesLeft: link.filesLeft,
			expiresAt: link.expiresAt.toISOString(),
		};
	}

	async function handleStart(request: FastifyRequest<StartRoute>, reply: FastifyReply): Promise<UploadTicket> {
		const { name, sizeBytes, password } = request.body;
		const startInput = { token: request.params.token, password, name, sizeBytes };
		const ticket = await options.guardLinkPassword(request, request.params.token, () => options.startLinkUpload(startInput));

		reply.code(HTTP_STATUS.created);

		return { uploadId: ticket.uploadId, name: ticket.name, url: ticket.url, fields: ticket.fields, expiresAt: ticket.expiresAt.toISOString() };
	}

	async function handleComplete(request: FastifyRequest<CompleteRoute>): Promise<{ name: string }> {
		return options.completeLinkUpload({ token: request.params.token, uploadId: request.params.uploadId });
	}
}
