import {
	API_PATHS,
	documentBatchSchema,
	documentPageSchema,
	documentsPendingSchema,
	fileFieldsResponseSchema,
	fileFieldsSchema,
	fillPath,
	type DocumentBatch,
	type DocumentKind,
	type DocumentPage,
	type DocumentSort,
	type DocumentsPending,
	type FileFields,
	type FileFieldsResponse,
	type NodeId,
} from '@archeion/shared';

import { apiQuery, type ApiQuery } from '@/api/apiQuery';
import { getJson, requestJson, type ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';

export function fileFieldsQuery(fileId: NodeId): ApiQuery<FileFieldsResponse> {
	return apiQuery(QUERY_KEYS.fileFields(fileId), () => getFileFields(fileId));
}

export const documentsPendingQuery = apiQuery(QUERY_KEYS.documentsPending, getPendingDocuments);

export type DocumentFilters = {
	readonly sort: DocumentSort;
	readonly kind: DocumentKind | null;
	// "YYYY-MM".
	readonly month: string | null;
	readonly minAmountCents: number | null;
};

// The model reads the fields now: a paid call, made only when the person asks.
export function extractFileFields(fileId: NodeId): Promise<ApiResult<FileFields>> {
	return requestJson({ method: 'POST', path: fillPath(API_PATHS.fileFields, { fileId }), schema: fileFieldsSchema });
}

// The model reads the next few of them: paid calls, made only when the person asks.
export function readDocumentBatch(signal: AbortSignal): Promise<ApiResult<DocumentBatch>> {
	return requestJson({ method: 'POST', path: API_PATHS.documentsRead, schema: documentBatchSchema, signal });
}

export function listDocuments(filters: DocumentFilters, cursor: string | null): Promise<ApiResult<DocumentPage>> {
	const query: Record<string, string> = { sort: filters.sort };

	if (cursor !== null) {
		query['cursor'] = cursor;
	}

	if (filters.kind !== null) {
		query['kind'] = filters.kind;
	}

	if (filters.month !== null) {
		query['month'] = filters.month;
	}

	if (filters.minAmountCents !== null) {
		query['minAmountCents'] = String(filters.minAmountCents);
	}

	return getJson(API_PATHS.documents, documentPageSchema, query);
}

function getFileFields(fileId: NodeId): Promise<ApiResult<FileFieldsResponse>> {
	return getJson(fillPath(API_PATHS.fileFields, { fileId }), fileFieldsResponseSchema);
}

// The files that read like documents and have no fields read yet.
function getPendingDocuments(): Promise<ApiResult<DocumentsPending>> {
	return getJson(API_PATHS.documentsPending, documentsPendingSchema);
}
