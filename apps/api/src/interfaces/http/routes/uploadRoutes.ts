import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	downloadLinkSchema,
	fileParamsSchema,
	fileSchema,
	startUploadRequestSchema,
	uploadParamsSchema,
	uploadTicketSchema,
	type DownloadLink,
	type FileDto,
	type UploadTicket,
} from '@archeion/shared';

import type { CompleteUpload } from '../../../application/files/completeUpload';
import type { GetDownloadUrl } from '../../../application/files/getDownloadUrl';
import type { StartUpload } from '../../../application/files/startUpload';
import { toFileDto } from '../nodeDto';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser } from '../session';

export type UploadRoutesOptions = {
	readonly startUpload: StartUpload;
	readonly completeUpload: CompleteUpload;
	readonly getDownloadUrl: GetDownloadUrl;
};

type StartUploadRoute = { Body: z.output<typeof startUploadRequestSchema> };
type CompleteUploadRoute = { Params: z.output<typeof uploadParamsSchema> };
type DownloadRoute = { Params: z.output<typeof fileParamsSchema> };

const HTTP_CREATED = 201;

/**
 * The two API halves of an upload (the file itself goes from the browser straight to storage in
 * between), and download links. Registered inside a session scope.
 */
export async function uploadRoutes(app: FastifyInstance, options: UploadRoutesOptions): Promise<void> {
	const startSchema = { body: startUploadRequestSchema, response: { [HTTP_CREATED]: uploadTicketSchema } };
	const completeSchema = { params: uploadParamsSchema, response: { 200: fileSchema } };
	const downloadSchema = { params: fileParamsSchema, response: { 200: downloadLinkSchema } };

	app.post<StartUploadRoute>(API_PATHS.uploads, { schema: startSchema, config: { rateLimit: RATE_LIMITS.startUpload } }, handleStart);
	app.post<CompleteUploadRoute>(API_PATHS.uploadComplete, { schema: completeSchema }, handleComplete);
	app.get<DownloadRoute>(API_PATHS.fileDownload, { schema: downloadSchema, config: { rateLimit: RATE_LIMITS.download } }, handleDownload);

	async function handleStart(request: FastifyRequest<StartUploadRoute>, reply: FastifyReply): Promise<UploadTicket> {
		const { id: ownerId } = getCurrentUser(request);
		const { parentId, name, sizeBytes, onConflict } = request.body;
		const ticket = await options.startUpload({ ownerId, parentId, name, sizeBytes, onConflict });

		reply.code(HTTP_CREATED);

		return { uploadId: ticket.uploadId, name: ticket.name, url: ticket.url, fields: ticket.fields, expiresAt: ticket.expiresAt.toISOString() };
	}

	async function handleComplete(request: FastifyRequest<CompleteUploadRoute>): Promise<FileDto> {
		const { id: ownerId } = getCurrentUser(request);
		const file = await options.completeUpload({ ownerId, uploadId: request.params.uploadId });

		return toFileDto(file);
	}

	async function handleDownload(request: FastifyRequest<DownloadRoute>): Promise<DownloadLink> {
		const { id: ownerId } = getCurrentUser(request);
		const download = await options.getDownloadUrl({ ownerId, fileId: request.params.fileId });

		return { url: download.url, expiresAt: download.expiresAt.toISOString() };
	}
}
