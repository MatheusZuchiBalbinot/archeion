import type { z } from 'zod';

import {
	API_PATHS,
	emptyTrashResponseSchema,
	fillApiPath,
	restoreConflictDetailsSchema,
	restoreResponseSchema,
	trashedNodeResponseSchema,
	trashPageSchema,
	type DeleteFromTrashRequest,
	type RestoreConflict,
	type RestoreRequest,
	type TrashPage,
} from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from '@/api/client';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';

// A restore either works, stops on name conflicts the person has to settle, or fails.
export type RestoreResult =
	| { readonly status: 'restored'; readonly count: number }
	| { readonly status: 'conflicts'; readonly conflicts: ReadonlyArray<RestoreConflict> }
	| { readonly status: 'failed'; readonly error: ApiErrorCode };

export function moveToTrash(nodeId: string): Promise<ApiResult<z.infer<typeof trashedNodeResponseSchema>>> {
	const path = fillApiPath(API_PATHS.nodeTrash, { nodeId });

	return requestJson({ method: 'POST', path, schema: trashedNodeResponseSchema });
}

// Part of the name filters the trash on the server, so every page holds to it.
export function listTrash(cursor: string | null, text: string | null): Promise<ApiResult<TrashPage>> {
	const query = { ...(cursor === null ? {} : { cursor }), ...(text === null ? {} : { q: text }) };

	return getJson(API_PATHS.trash, trashPageSchema, query);
}

export async function restoreFromTrash(request: RestoreRequest): Promise<RestoreResult> {
	const result = await requestJson({ method: 'POST', path: API_PATHS.trashRestore, schema: restoreResponseSchema, body: request });

	if (result.ok) {
		return { status: 'restored', count: result.data.items.length };
	}

	const details = restoreConflictDetailsSchema.safeParse(result.details);
	const isConflict = result.error === 'restore_conflict' && details.success;

	return isConflict ? { status: 'conflicts', conflicts: details.data.conflicts } : { status: 'failed', error: result.error };
}

export function emptyTrash(): Promise<ApiResult<z.infer<typeof emptyTrashResponseSchema>>> {
	return requestJson({ method: 'POST', path: API_PATHS.trashEmpty, schema: emptyTrashResponseSchema });
}

export function deleteFromTrash(request: DeleteFromTrashRequest): Promise<ApiResult<z.infer<typeof emptyTrashResponseSchema>>> {
	return requestJson({ method: 'POST', path: API_PATHS.trashDelete, schema: emptyTrashResponseSchema, body: request });
}
