import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	fileSchema,
	startUploadRequestSchema,
	uploadParamsSchema,
	uploadTicketSchema,
	type FileDto,
	type UploadTicket,
} from '@archeion/shared';

import type { CompleteUpload } from '../../../application/files/completeUpload';
import type { StartUpload } from '../../../application/files/startUpload';
import { toFileDto } from '../nodeDto';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser } from '../session';

export type UploadRoutesOptions = {
	readonly startUpload: StartUpload;
	readonly completeUpload: CompleteUpload;
};

type StartUploadRoute = { Body: z.output<typeof startUploadRequestSchema> };
type CompleteUploadRoute = { Params: z.output<typeof uploadParamsSchema> };

const HTTP_CREATED = 201;

/**
 * The two API halves of an upload; the file itself goes from the browser straight to storage in
 * between. Registered inside a session scope.
 */
export async function uploadRoutes(app: FastifyInstance, options: UploadRoutesOptions): Promise<void> {
	const startSchema = { body: startUploadRequestSchema, response: { [HTTP_CREATED]: uploadTicketSchema } };
	const completeSchema = { params: uploadParamsSchema, response: { 200: fileSchema } };

	app.post<StartUploadRoute>(API_PATHS.uploads, { schema: startSchema, config: { rateLimit: RATE_LIMITS.startUpload } }, handleStart);
	app.post<CompleteUploadRoute>(API_PATHS.uploadComplete, { schema: completeSchema }, handleComplete);

	async function handleStart(request: FastifyRequest<StartUploadRoute>, reply: FastifyReply): Promise<UploadTicket> {
		const { id: ownerId } = getCurrentUser(request);
		const { parentId, name, sizeBytes } = request.body;
		const ticket = await options.startUpload({ ownerId, parentId, name, sizeBytes });

		reply.code(HTTP_CREATED);

		return { uploadId: ticket.uploadId, url: ticket.url, fields: ticket.fields, expiresAt: ticket.expiresAt.toISOString() };
	}

	async function handleComplete(request: FastifyRequest<CompleteUploadRoute>): Promise<FileDto> {
		const { id: ownerId } = getCurrentUser(request);
		const file = await options.completeUpload({ ownerId, uploadId: request.params.uploadId });

		return toFileDto(file);
	}
}
