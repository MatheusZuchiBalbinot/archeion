import {
	API_PATHS,
	documentBatchSchema,
	documentPageSchema,
	documentsPendingSchema,
	documentSummarySchema,
	fileFieldsResponseSchema,
	fileFieldsSchema,
	fillPath,
	type DocumentBatch,
	type DocumentKind,
	type DocumentPage,
	type DocumentSort,
	type DocumentsPending,
	type DocumentSummary,
	type FileFields,
	type FileFieldsResponse,
	type NodeId,
} from '@archeion/shared';

import { apiQuery, type ApiQuery } from '@/api/apiQuery';
import { getJson, requestJson, type ApiResult, type QueryParams } from '@/api/client';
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
	readonly counterparty: string | null;
	// Only what falls due from today to so many days ahead.
	readonly dueWithinDays: number | null;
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
	return getJson(API_PATHS.documents, documentPageSchema, { ...filterParamsOf(filters), sort: filters.sort, cursor });
}

// How many documents the filters keep and their totals, with the spending by month for the chart.
export function documentSummaryQuery(filters: DocumentFilters): ApiQuery<DocumentSummary> {
	return apiQuery(QUERY_KEYS.documentSummary(filters), () => getJson(API_PATHS.documentsSummary, documentSummarySchema, filterParamsOf(filters)));
}

// What is not set stays out of the address.
function filterParamsOf(filters: DocumentFilters): QueryParams {
	return {
		kind: filters.kind,
		month: filters.month,
		minAmountCents: filters.minAmountCents === null ? null : String(filters.minAmountCents),
		counterparty: filters.counterparty,
		dueWithinDays: filters.dueWithinDays === null ? null : String(filters.dueWithinDays),
	};
}

function getFileFields(fileId: NodeId): Promise<ApiResult<FileFieldsResponse>> {
	return getJson(fillPath(API_PATHS.fileFields, { fileId }), fileFieldsResponseSchema);
}

// The files that read like documents and have no fields read yet.
function getPendingDocuments(): Promise<ApiResult<DocumentsPending>> {
	return getJson(API_PATHS.documentsPending, documentsPendingSchema);
}
