import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	documentBatchSchema,
	documentPageSchema,
	documentQuerySchema,
	documentsPendingSchema,
	fileFieldsResponseSchema,
	fileFieldsSchema,
	fileParamsSchema,
	type DocumentBatch,
	type DocumentPage,
	type DocumentsPending,
	type FileFields,
	type FileFieldsResponse,
} from '@archeion/shared';

import type { StoredFields } from '../../../application/documents/fileFieldsRepository';
import type { ListDocuments } from '../../../application/documents/listDocuments';
import type { ReadDocumentBatch } from '../../../application/documents/readDocumentBatch';
import type { ReadFileFields } from '../../../application/documents/readFileFields';
import { toLocatedNodeDto } from '../nodeDto';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser } from '../session';

export type DocumentRoutesOptions = {
	readonly readFileFields: ReadFileFields;
	readonly listDocuments: ListDocuments;
	readonly readDocumentBatch: ReadDocumentBatch;
};

type FieldsRoute = { Params: z.output<typeof fileParamsSchema> };
type DocumentsRoute = { Querystring: z.output<typeof documentQuerySchema> };

/**
 * The fields of a document: what was read (GET), and reading them now with the model (POST, a paid
 * call, under the summary's limiter). And the documents read, filtered and sorted. Registered inside
 * a session scope.
 */
export async function documentRoutes(app: FastifyInstance, options: DocumentRoutesOptions): Promise<void> {
	const findSchema = { params: fileParamsSchema, response: { 200: fileFieldsResponseSchema } };
	const extractSchema = { params: fileParamsSchema, response: { 200: fileFieldsSchema } };
	const listSchema = { querystring: documentQuerySchema, response: { 200: documentPageSchema } };

	app.get<FieldsRoute>(API_PATHS.fileFields, { schema: findSchema }, handleFind);
	app.post<FieldsRoute>(API_PATHS.fileFields, { schema: extractSchema, config: { rateLimit: RATE_LIMITS.summary } }, handleExtract);
	app.get<DocumentsRoute>(API_PATHS.documents, { schema: listSchema }, handleList);
	app.get(API_PATHS.documentsPending, { schema: { response: { 200: documentsPendingSchema } } }, handlePending);
	// Each batch is a few paid calls: the summary's limiter holds them as it holds one.
	app.post(
		API_PATHS.documentsRead,
		{ schema: { response: { 200: documentBatchSchema } }, config: { rateLimit: RATE_LIMITS.summary } },
		handleReadBatch,
	);

	async function handleFind(request: FastifyRequest<FieldsRoute>): Promise<FileFieldsResponse> {
		const { id: ownerId } = getCurrentUser(request);
		const fields = await options.readFileFields.find({ ownerId, fileId: request.params.fileId });

		return { fields: fields === null ? null : toFieldsDto(fields) };
	}

	async function handleExtract(request: FastifyRequest<FieldsRoute>): Promise<FileFields> {
		const { id: ownerId } = getCurrentUser(request);

		return toFieldsDto(await options.readFileFields.extract({ ownerId, fileId: request.params.fileId }));
	}

	async function handlePending(request: FastifyRequest): Promise<DocumentsPending> {
		return { count: await options.readDocumentBatch.pending(getCurrentUser(request).id) };
	}

	async function handleReadBatch(request: FastifyRequest): Promise<DocumentBatch> {
		return options.readDocumentBatch.readNext(getCurrentUser(request).id);
	}

	async function handleList(request: FastifyRequest<DocumentsRoute>): Promise<DocumentPage> {
		const { id: ownerId } = getCurrentUser(request);
		const { cursor, limit, sort, kind, month, minAmountCents } = request.query;
		const input = { ownerId, cursor, limit, sort, kind: kind ?? null, month: month ?? null, minAmountCents: minAmountCents ?? null };
		const page = await options.listDocuments(input);
		const items = page.items.map((entry) => ({ item: toLocatedNodeDto(entry), fields: toFieldsDto(entry.fields) }));

		return { items, nextCursor: page.nextCursor };
	}
}

function toFieldsDto(fields: StoredFields): FileFields {
	return { ...fields, extractedAt: fields.extractedAt.toISOString() };
}
