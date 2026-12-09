import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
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

import { generateToken } from '../../../application/shared/secureTokens';
import type { GrantShareAccess } from '../../../application/shares/grantShareAccess';
import type { ResolvePublicShare } from '../../../application/shares/resolvePublicShare';
import type { UnlockPublicShare } from '../../../application/shares/unlockPublicShare';
import type { StoredFile } from '../../../domain/nodes/node';
import { VISIT_COOKIE, VISIT_COOKIE_OPTIONS } from '../cookies';
import { RATE_LIMITS, type LinkPasswordGuard } from '../rateLimits';
import { publicLinkView } from './publicLinkView';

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
 * The `unlock` POST tells what the link holds without counting an access; `access` hands it out. The password goes in
 * the body, never in the address. Any failure but a wrong password is the same 404, the limiters count per IP, and the
 * token never reaches the logs.
 */
export async function publicShareRoutes(app: FastifyInstance, options: PublicShareRoutesOptions): Promise<void> {
	const resolveSchema = { params: shareTokenParamsSchema, response: { 200: publicShareSchema } };
	const accessSchema = {
		params: shareTokenParamsSchema,
		body: shareAccessRequestSchema,
		response: { 200: shareAccessSchema },
	};
	const unlockSchema = {
		params: shareTokenParamsSchema,
		body: shareAccessRequestSchema,
		response: { 200: shareDetailsSchema },
	};

	app.get<PublicShareRoute>(
		API_PATHS.publicShare,
		{ schema: resolveSchema, config: { rateLimit: RATE_LIMITS.publicShare } },
		handleResolve,
	);
	app.post<ShareAccessRoute>(
		API_PATHS.publicShareAccess,
		{ schema: accessSchema, config: { rateLimit: RATE_LIMITS.shareAccess } },
		handleAccess,
	);
	app.post<ShareAccessRoute>(
		API_PATHS.publicShareUnlock,
		{ schema: unlockSchema, config: { rateLimit: RATE_LIMITS.linkUnlock } },
		handleUnlock,
	);

	async function handleResolve(request: FastifyRequest<PublicShareRoute>): Promise<PublicShare> {
		const { file, requiresPassword } = await options.resolvePublicShare({
			token: request.params.token,
			visitId: visitIdOf(request),
		});

		return publicLinkView(requiresPassword, () => detailsOf(file));
	}

	async function handleUnlock(request: FastifyRequest<ShareAccessRoute>): Promise<ShareDetails> {
		const unlockInput = { token: request.params.token, password: request.body.password, visitId: visitIdOf(request) };
		const file = await options.guardLinkPassword(request, request.params.token, () =>
			options.unlockPublicShare(unlockInput),
		);

		return detailsOf(file);
	}

	// A browser without a visit gets one with the file; it was already counted under it.
	async function handleAccess(request: FastifyRequest<ShareAccessRoute>, reply: FastifyReply): Promise<ShareAccess> {
		const visitId = visitIdOf(request) ?? generateToken();
		const accessInput = { token: request.params.token, password: request.body.password, visitId };
		const { download } = await options.guardLinkPassword(request, request.params.token, () =>
			options.grantShareAccess(accessInput),
		);

		reply.setCookie(VISIT_COOKIE, visitId, VISIT_COOKIE_OPTIONS);

		return { download: { url: download.url, expiresAt: download.expiresAt.toISOString() } };
	}
}

function visitIdOf(request: FastifyRequest): string | null {
	return request.cookies[VISIT_COOKIE] ?? null;
}

function detailsOf(file: StoredFile): ShareDetails {
	return { name: file.name, sizeBytes: file.sizeBytes, contentType: file.contentType };
}
