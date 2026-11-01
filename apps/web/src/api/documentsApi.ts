import {
	API_PATHS,
	documentPageSchema,
	fileFieldsResponseSchema,
	fileFieldsSchema,
	fillApiPath,
	type DocumentKind,
	type DocumentPage,
	type DocumentSort,
	type FileFields,
	type FileFieldsResponse,
} from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from './client';

export type DocumentFilters = {
	readonly sort: DocumentSort;
	readonly kind: DocumentKind | null;
	// "YYYY-MM".
	readonly month: string | null;
	readonly minAmountCents: number | null;
};

export function getFileFields(fileId: string): Promise<ApiResult<FileFieldsResponse>> {
	return getJson(fillApiPath(API_PATHS.fileFields, { fileId }), fileFieldsResponseSchema);
}

// The model reads the fields now: a paid call, made only when the person asks.
export function extractFileFields(fileId: string): Promise<ApiResult<FileFields>> {
	return requestJson({ method: 'POST', path: fillApiPath(API_PATHS.fileFields, { fileId }), schema: fileFieldsSchema });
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
