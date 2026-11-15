import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	downloadLinkSchema,
	fileAccessBodySchema,
	fileParamsSchema,
	fileSchema,
	HTTP_STATUS,
	startUploadRequestSchema,
	uploadParamsSchema,
	uploadTicketSchema,
	type DownloadLink,
	type FileDto,
	type UploadTicket,
} from '@archeion/shared';

import type { RecordFileAccess } from '../../../application/activity/recordFileAccess';
import type { CompleteUpload } from '../../../application/files/completeUpload';
import type { DiscardUpload } from '../../../application/files/discardUpload';
import type { GetDownloadUrl } from '../../../application/files/getDownloadUrl';
import type { GetImageUrl } from '../../../application/files/getImageUrl';
import type { StartUpload } from '../../../application/files/startUpload';
import type { GetTrashedFileUrl } from '../../../application/trash/getTrashedFileUrl';
import { toFileDto } from '../nodeDto';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser } from '../session';

export type UploadRoutesOptions = {
	readonly startUpload: StartUpload;
	readonly completeUpload: CompleteUpload;
	readonly discardUpload: DiscardUpload;
	readonly getDownloadUrl: GetDownloadUrl;
	readonly getImageUrl: GetImageUrl;
	readonly getTrashedFileUrl: GetTrashedFileUrl;
	readonly recordFileAccess: RecordFileAccess;
};

type StartUploadRoute = { Body: z.output<typeof startUploadRequestSchema> };
type UploadRoute = { Params: z.output<typeof uploadParamsSchema> };
type DownloadRoute = { Params: z.output<typeof fileParamsSchema> };
type FileAccessRoute = { Params: z.output<typeof fileParamsSchema>; Body: z.output<typeof fileAccessBodySchema> };

/**
 * The two API halves of an upload (the file itself goes from the browser straight to storage in
 * between) and its discarding when canceled, download links, and the page saying a file was viewed or downloaded by those links.
 * Registered inside a session scope.
 */
export async function uploadRoutes(app: FastifyInstance, options: UploadRoutesOptions): Promise<void> {
	const startSchema = { body: startUploadRequestSchema, response: { [HTTP_STATUS.created]: uploadTicketSchema } };
	const completeSchema = { params: uploadParamsSchema, response: { 200: fileSchema } };
	const discardSchema = { params: uploadParamsSchema };
	const downloadSchema = { params: fileParamsSchema, response: { 200: downloadLinkSchema } };
	const accessSchema = { params: fileParamsSchema, body: fileAccessBodySchema };

	app.post<StartUploadRoute>(API_PATHS.uploads, { schema: startSchema, config: { rateLimit: RATE_LIMITS.startUpload } }, handleStart);
	app.post<UploadRoute>(API_PATHS.uploadComplete, { schema: completeSchema }, handleComplete);
	app.delete<UploadRoute>(API_PATHS.upload, { schema: discardSchema }, handleDiscard);
	app.get<DownloadRoute>(API_PATHS.fileDownload, { schema: downloadSchema, config: { rateLimit: RATE_LIMITS.download } }, handleDownload);
	app.get<DownloadRoute>(API_PATHS.fileImage, { schema: downloadSchema, config: { rateLimit: RATE_LIMITS.imageLink } }, handleImage);
	app.get<DownloadRoute>(
		API_PATHS.trashFileDownload,
		{ schema: downloadSchema, config: { rateLimit: RATE_LIMITS.trashDownload } },
		handleTrashDownload,
	);
	app.post<FileAccessRoute>(API_PATHS.fileAccess, { schema: accessSchema, config: { rateLimit: RATE_LIMITS.download } }, handleAccess);

	async function handleStart(request: FastifyRequest<StartUploadRoute>, reply: FastifyReply): Promise<UploadTicket> {
		const { id: ownerId } = getCurrentUser(request);
		const { parentId, name, sizeBytes, onConflict } = request.body;
		const ticket = await options.startUpload({ ownerId, parentId, name, sizeBytes, onConflict, uploadLinkId: null });

		reply.code(HTTP_STATUS.created);

		return { uploadId: ticket.uploadId, name: ticket.name, url: ticket.url, fields: ticket.fields, expiresAt: ticket.expiresAt.toISOString() };
	}

	async function handleComplete(request: FastifyRequest<UploadRoute>): Promise<FileDto> {
		const { id: ownerId } = getCurrentUser(request);
		const file = await options.completeUpload({ ownerId, uploadId: request.params.uploadId, source: 'owner' });

		return toFileDto(file);
	}

	async function handleDiscard(request: FastifyRequest<UploadRoute>, reply: FastifyReply): Promise<void> {
		const { id: ownerId } = getCurrentUser(request);

		await options.discardUpload({ ownerId, uploadId: request.params.uploadId });

		return reply.code(HTTP_STATUS.noContent).send();
	}

	async function handleTrashDownload(request: FastifyRequest<DownloadRoute>): Promise<DownloadLink> {
		const { id: ownerId } = getCurrentUser(request);
		const download = await options.getTrashedFileUrl({ ownerId, fileId: request.params.fileId });

		return { url: download.url, expiresAt: download.expiresAt.toISOString() };
	}

	async function handleDownload(request: FastifyRequest<DownloadRoute>): Promise<DownloadLink> {
		const { id: ownerId } = getCurrentUser(request);
		const download = await options.getDownloadUrl({ ownerId, fileId: request.params.fileId });

		return { url: download.url, expiresAt: download.expiresAt.toISOString() };
	}

	async function handleImage(request: FastifyRequest<DownloadRoute>): Promise<DownloadLink> {
		const { id: ownerId } = getCurrentUser(request);
		const image = await options.getImageUrl({ ownerId, fileId: request.params.fileId });

		return { url: image.url, expiresAt: image.expiresAt.toISOString() };
	}

	async function handleAccess(request: FastifyRequest<FileAccessRoute>, reply: FastifyReply): Promise<void> {
		const { id: ownerId } = getCurrentUser(request);

		await options.recordFileAccess({ ownerId, fileId: request.params.fileId, kind: request.body.kind });

		return reply.code(HTTP_STATUS.noContent).send();
	}
}
