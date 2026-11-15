import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	HTTP_STATUS,
	publicUploadCompletedSchema,
	publicUploadLinkSchema,
	publicUploadStartRequestSchema,
	uploadLinkDetailsSchema,
	uploadLinkTokenParamsSchema,
	uploadLinkUnlockRequestSchema,
	uploadLinkUploadParamsSchema,
	uploadTicketSchema,
	type PublicUploadLink,
	type UploadLinkDetails,
	type UploadTicket,
} from '@archeion/shared';

import type { CompleteLinkUpload } from '../../../application/uploadLinks/completeLinkUpload';
import type { DiscardLinkUpload } from '../../../application/uploadLinks/discardLinkUpload';
import type { PublicUploadLinkView, ResolveUploadLink } from '../../../application/uploadLinks/resolveUploadLink';
import type { StartLinkUpload } from '../../../application/uploadLinks/startLinkUpload';
import type { UnlockUploadLink } from '../../../application/uploadLinks/unlockUploadLink';
import { RATE_LIMITS, type LinkPasswordGuard } from '../rateLimits';

export type PublicUploadLinkServices = {
	readonly resolveUploadLink: ResolveUploadLink;
	readonly startLinkUpload: StartLinkUpload;
	readonly completeLinkUpload: CompleteLinkUpload;
	readonly discardLinkUpload: DiscardLinkUpload;
	readonly unlockUploadLink: UnlockUploadLink;
};

export type PublicUploadLinkRoutesOptions = PublicUploadLinkServices & {
	readonly guardLinkPassword: LinkPasswordGuard;
};

type TokenRoute = { Params: z.output<typeof uploadLinkTokenParamsSchema> };
type StartRoute = TokenRoute & { Body: z.output<typeof publicUploadStartRequestSchema> };
type UnlockRoute = TokenRoute & { Body: z.output<typeof uploadLinkUnlockRequestSchema> };
type UploadRoute = { Params: z.output<typeof uploadLinkUploadParamsSchema> };

/**
 * Sending files through an upload link, without a session: what the link is for (behind a password,
 * only once `POST .../unlock` gets the right one), then the two halves of each upload, and the
 * discarding of one canceled. Any failure but a wrong password is the same 404, the limiters count per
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
	const discardSchema = { params: uploadLinkUploadParamsSchema };
	const unlockSchema = { params: uploadLinkTokenParamsSchema, body: uploadLinkUnlockRequestSchema, response: { 200: uploadLinkDetailsSchema } };
	const uploadLimit = { rateLimit: RATE_LIMITS.publicUpload };

	app.get<TokenRoute>(API_PATHS.publicUploadLink, { schema: resolveSchema, config: { rateLimit: RATE_LIMITS.publicShare } }, handleResolve);
	app.post<UnlockRoute>(API_PATHS.publicUploadLinkUnlock, { schema: unlockSchema, config: { rateLimit: RATE_LIMITS.linkUnlock } }, handleUnlock);
	app.post<StartRoute>(API_PATHS.publicUploadLinkUploads, { schema: startSchema, config: uploadLimit }, handleStart);
	app.post<UploadRoute>(API_PATHS.publicUploadLinkComplete, { schema: completeSchema, config: uploadLimit }, handleComplete);
	app.delete<UploadRoute>(API_PATHS.publicUploadLinkUpload, { schema: discardSchema, config: uploadLimit }, handleDiscard);

	async function handleResolve(request: FastifyRequest<TokenRoute>): Promise<PublicUploadLink> {
		const link = await options.resolveUploadLink(request.params.token);

		if (link.requiresPassword) {
			return { requiresPassword: true };
		}

		return { ...detailsOf(link), requiresPassword: false };
	}

	async function handleUnlock(request: FastifyRequest<UnlockRoute>): Promise<UploadLinkDetails> {
		const unlockInput = { token: request.params.token, password: request.body.password };
		const link = await options.guardLinkPassword(request, request.params.token, () => options.unlockUploadLink(unlockInput));

		return detailsOf(link);
	}

	async function handleStart(request: FastifyRequest<StartRoute>, reply: FastifyReply): Promise<UploadTicket> {
		const { name, sizeBytes, password } = request.body;
		const startInput = { token: request.params.token, password, name, sizeBytes };
		const ticket = await options.guardLinkPassword(request, request.params.token, () => options.startLinkUpload(startInput));

		reply.code(HTTP_STATUS.created);

		return { uploadId: ticket.uploadId, name: ticket.name, url: ticket.url, fields: ticket.fields, expiresAt: ticket.expiresAt.toISOString() };
	}

	async function handleComplete(request: FastifyRequest<UploadRoute>): Promise<{ name: string }> {
		return options.completeLinkUpload({ token: request.params.token, uploadId: request.params.uploadId });
	}

	async function handleDiscard(request: FastifyRequest<UploadRoute>, reply: FastifyReply): Promise<void> {
		await options.discardLinkUpload({ token: request.params.token, uploadId: request.params.uploadId });

		return reply.code(HTTP_STATUS.noContent).send();
	}
}

function detailsOf(link: PublicUploadLinkView): UploadLinkDetails {
	return { folderName: link.folderName, filesLeft: link.filesLeft, expiresAt: link.expiresAt.toISOString() };
}
