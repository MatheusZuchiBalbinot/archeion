import {
	API_PATHS,
	emptyTrashResponseSchema,
	fillPath,
	restoreConflictDetailsSchema,
	restoreResponseSchema,
	trashedNodeResponseSchema,
	trashedNodesResponseSchema,
	trashPageSchema,
	type DeleteFromTrashRequest,
	type EmptyTrashResponse,
	type NodeDto,
	type NodeId,
	type RestoreConflict,
	type RestoreRequest,
	type TrashedNodeResponse,
	type TrashedNodesResponse,
	type TrashPage,
} from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from '@/api/client';
import { API_ERROR_CODE } from '@/constants/archeion';

// A restore that went through either worked or stopped on name conflicts the person has to settle.
export type RestoreOutcome =
	| { readonly status: 'restored'; readonly items: ReadonlyArray<NodeDto> }
	| { readonly status: 'conflicts'; readonly conflicts: ReadonlyArray<RestoreConflict> };

// Several items to the trash at once, each in a batch of its own: all of them, or none.
export function moveManyToTrash(nodeIds: ReadonlyArray<NodeId>): Promise<ApiResult<TrashedNodesResponse>> {
	return requestJson({ method: 'POST', path: API_PATHS.nodesTrash, schema: trashedNodesResponseSchema, body: { nodeIds } });
}

export function moveToTrash(nodeId: NodeId): Promise<ApiResult<TrashedNodeResponse>> {
	const path = fillPath(API_PATHS.nodeTrash, { nodeId });

	return requestJson({ method: 'POST', path, schema: trashedNodeResponseSchema });
}

// Part of the name filters the trash on the server, so every page holds to it.
export function listTrash(cursor: string | null, text: string | null): Promise<ApiResult<TrashPage>> {
	return getJson(API_PATHS.trash, trashPageSchema, { cursor, q: text });
}

export async function restoreFromTrash(request: RestoreRequest): Promise<ApiResult<RestoreOutcome>> {
	const result = await requestJson({ method: 'POST', path: API_PATHS.trashRestore, schema: restoreResponseSchema, body: request });

	if (result.ok) {
		return { ok: true, data: { status: 'restored', items: result.data.items } };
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
