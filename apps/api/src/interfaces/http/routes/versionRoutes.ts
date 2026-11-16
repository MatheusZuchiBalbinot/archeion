import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	downloadLinkSchema,
	fileParamsSchema,
	fileSchema,
	fileVersionListSchema,
	fileVersionParamsSchema,
	HTTP_STATUS,
	startFileUploadRequestSchema,
	uploadTicketSchema,
	versionTextsSchema,
	type DownloadLink,
	type FileDto,
	type FileVersionDto,
	type FileVersionList,
	type UploadTicket,
	type VersionTexts,
} from '@archeion/shared';

import type { StartFileUpload } from '../../../application/files/startFileUpload';
import type { DeleteFileVersion } from '../../../application/versions/deleteFileVersion';
import type { FileVersion } from '../../../application/versions/fileVersionRepository';
import type { GetVersionDownloadUrl } from '../../../application/versions/getVersionDownloadUrl';
import type { ListFileVersions } from '../../../application/versions/listFileVersions';
import type { ReadVersionTexts } from '../../../application/versions/readVersionTexts';
import type { RestoreFileVersion } from '../../../application/versions/restoreFileVersion';
import { toFileDto } from '../nodeDto';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser } from '../session';

export type VersionRoutesOptions = {
	readonly listFileVersions: ListFileVersions;
	readonly getVersionDownloadUrl: GetVersionDownloadUrl;
	readonly readVersionTexts: ReadVersionTexts;
	readonly restoreFileVersion: RestoreFileVersion;
	readonly deleteFileVersion: DeleteFileVersion;
	readonly startFileUpload: StartFileUpload;
};

type FileRoute = { Params: z.output<typeof fileParamsSchema> };
type VersionRoute = { Params: z.output<typeof fileVersionParamsSchema> };
type FileUploadRoute = { Params: z.output<typeof fileParamsSchema>; Body: z.output<typeof startFileUploadRequestSchema> };

/**
 * The contents of a file: start an upload of a new one (completed as any upload), and the earlier
 * ones: list them, download one, read its text beside the current one's, make one the current
 * content again, or delete one for good.
 * Registered inside a session scope.
 */
export async function versionRoutes(app: FastifyInstance, options: VersionRoutesOptions): Promise<void> {
	const listSchema = { params: fileParamsSchema, response: { 200: fileVersionListSchema } };
	const downloadSchema = { params: fileVersionParamsSchema, response: { 200: downloadLinkSchema } };
	const textsSchema = { params: fileVersionParamsSchema, response: { 200: versionTextsSchema } };
	const restoreSchema = { params: fileVersionParamsSchema, response: { 200: fileSchema } };
	const uploadSchema = { params: fileParamsSchema, body: startFileUploadRequestSchema, response: { [HTTP_STATUS.created]: uploadTicketSchema } };

	app.get<FileRoute>(API_PATHS.fileVersions, { schema: listSchema }, handleList);
	app.get<VersionRoute>(API_PATHS.fileVersionDownload, { schema: downloadSchema, config: { rateLimit: RATE_LIMITS.download } }, handleDownload);
	app.get<VersionRoute>(API_PATHS.fileVersionTexts, { schema: textsSchema }, handleTexts);
	app.post<VersionRoute>(API_PATHS.fileVersionRestore, { schema: restoreSchema }, handleRestore);
	app.delete<VersionRoute>(API_PATHS.fileVersion, { schema: { params: fileVersionParamsSchema } }, handleDelete);
	app.post<FileUploadRoute>(API_PATHS.fileUploads, { schema: uploadSchema, config: { rateLimit: RATE_LIMITS.startFileUpload } }, handleUpload);

	async function handleUpload(request: FastifyRequest<FileUploadRoute>, reply: FastifyReply): Promise<UploadTicket> {
		const { id: ownerId } = getCurrentUser(request);
		const { sizeBytes, baseUpdatedAt } = request.body;
		const input = { ownerId, fileId: request.params.fileId, baseUpdatedAt: new Date(baseUpdatedAt), sizeBytes };
		const ticket = await options.startFileUpload(input);

		reply.code(HTTP_STATUS.created);

		return { uploadId: ticket.uploadId, name: ticket.name, url: ticket.url, fields: ticket.fields, expiresAt: ticket.expiresAt.toISOString() };
	}

	async function handleList(request: FastifyRequest<FileRoute>): Promise<FileVersionList> {
		const { id: ownerId } = getCurrentUser(request);
		const versions = await options.listFileVersions({ ownerId, fileId: request.params.fileId });

		return { items: versions.map(toFileVersionDto) };
	}

	async function handleDownload(request: FastifyRequest<VersionRoute>): Promise<DownloadLink> {
		const { id: ownerId } = getCurrentUser(request);
		const { fileId, versionId } = request.params;
		const download = await options.getVersionDownloadUrl({ ownerId, fileId, versionId });

		return { url: download.url, expiresAt: download.expiresAt.toISOString() };
	}

	async function handleTexts(request: FastifyRequest<VersionRoute>): Promise<VersionTexts> {
		const { id: ownerId } = getCurrentUser(request);
		const { fileId, versionId } = request.params;

		return options.readVersionTexts({ ownerId, fileId, versionId });
	}

	async function handleRestore(request: FastifyRequest<VersionRoute>): Promise<FileDto> {
		const { id: ownerId } = getCurrentUser(request);
		const { fileId, versionId } = request.params;

		return toFileDto(await options.restoreFileVersion({ ownerId, fileId, versionId }));
	}

	async function handleDelete(request: FastifyRequest<VersionRoute>, reply: FastifyReply): Promise<FastifyReply> {
		const { id: ownerId } = getCurrentUser(request);
		const { fileId, versionId } = request.params;

		await options.deleteFileVersion({ ownerId, fileId, versionId });

		return reply.code(HTTP_STATUS.noContent).send();
	}
}

function toFileVersionDto(version: FileVersion): FileVersionDto {
	return { id: version.id, sizeBytes: version.sizeBytes, contentType: version.contentType, createdAt: version.createdAt.toISOString() };
}
