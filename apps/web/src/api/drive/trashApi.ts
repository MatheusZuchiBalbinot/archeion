import {
	API_PATHS,
	downloadLinkSchema,
	emptyTrashResponseSchema,
	fillPath,
	itemTypeCountsSchema,
	restoreConflictDetailsSchema,
	restoreResponseSchema,
	trashedNodeResponseSchema,
	trashedNodesResponseSchema,
	trashPageSchema,
	type DeleteFromTrashRequest,
	type DownloadLink,
	type EmptyTrashResponse,
	type ItemType,
	type ItemTypeCounts,
	type NodeDto,
	type NodeId,
	type RestoreConflict,
	type RestoreRequest,
	type TrashedNodeResponse,
	type TrashedNodesResponse,
	type TrashPage,
	type TrashSort,
} from '@archeion/shared';

import { apiQuery, type ApiQuery } from '@/api/apiQuery';
import { getJson, requestJson, type ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';
import { API_ERROR_CODE } from '@/constants/archeion';

// A restore that went through either worked or stopped on name conflicts the person has to settle.
export type RestoreOutcome =
	| { readonly status: 'restored'; readonly items: ReadonlyArray<NodeDto>; readonly revokedLinkCount: number }
	| { readonly status: 'conflicts'; readonly conflicts: ReadonlyArray<RestoreConflict> };

export type TrashPageRequest = {
	readonly cursor: string | null;
	// Part of the name of what was trashed, or null for all.
	readonly text: string | null;
	// The kind of what was trashed, or null for all.
	readonly type: ItemType | null;
	readonly sort: TrashSort;
};

// Several items to the trash at once, each in a batch of its own: all of them, or none.
export function moveManyToTrash(nodeIds: ReadonlyArray<NodeId>): Promise<ApiResult<TrashedNodesResponse>> {
	return requestJson({ method: 'POST', path: API_PATHS.nodesTrash, schema: trashedNodesResponseSchema, body: { nodeIds } });
}

export function moveToTrash(nodeId: NodeId): Promise<ApiResult<TrashedNodeResponse>> {
	const path = fillPath(API_PATHS.nodeTrash, { nodeId });

	return requestJson({ method: 'POST', path, schema: trashedNodeResponseSchema });
}

// The filters apply on the server, so every page holds to them.
export function listTrash({ cursor, text, type, sort }: TrashPageRequest): Promise<ApiResult<TrashPage>> {
	return getJson(API_PATHS.trash, trashPageSchema, { cursor, q: text, type, sort });
}

// How many items of each kind the trash holds under the name typed, whatever kind is picked.
export function trashTypesQuery(text: string | null): ApiQuery<ItemTypeCounts> {
	return apiQuery(QUERY_KEYS.trashTypes(text), () => getJson(API_PATHS.trashTypes, itemTypeCountsSchema, { q: text }));
}

export async function restoreFromTrash(request: RestoreRequest): Promise<ApiResult<RestoreOutcome>> {
	const result = await requestJson({ method: 'POST', path: API_PATHS.trashRestore, schema: restoreResponseSchema, body: request });

	if (result.ok) {
		return { ok: true, data: { status: 'restored', items: result.data.items, revokedLinkCount: result.data.revokedLinkCount } };
	}

	const details = restoreConflictDetailsSchema.safeParse(result.details);
	const isConflict = result.error === API_ERROR_CODE.restore_conflict && details.success;

	return isConflict ? { ok: true, data: { status: 'conflicts', conflicts: details.data.conflicts } } : result;
}

export function emptyTrash(): Promise<ApiResult<EmptyTrashResponse>> {
	return requestJson({ method: 'POST', path: API_PATHS.trashEmpty, schema: emptyTrashResponseSchema });
}

export function deleteFromTrash(request: DeleteFromTrashRequest): Promise<ApiResult<EmptyTrashResponse>> {
	return requestJson({ method: 'POST', path: API_PATHS.trashDelete, schema: emptyTrashResponseSchema, body: request });
}

// A short link to a file in the trash, for looking at it before restoring it.
export function getTrashedFileLink(fileId: NodeId): Promise<ApiResult<DownloadLink>> {
	return getJson(fillPath(API_PATHS.trashFileDownload, { fileId }), downloadLinkSchema);
}
