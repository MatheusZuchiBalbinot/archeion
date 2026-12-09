import { z } from 'zod';

import {
	API_PATHS,
	fillPath,
	noteListSchema,
	noteSchema,
	type NodeId,
	type NoteDto,
	type NoteId,
	type NoteList,
} from '@archeion/shared';

import { apiQuery, type ApiQuery } from '@/api/apiQuery';
import { getJson, requestJson, type ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';

export function notesQuery(nodeId: NodeId): ApiQuery<NoteList> {
	return apiQuery(QUERY_KEYS.nodeNotes(nodeId), () => listNotes(nodeId));
}

const noContentSchema = z.null();

export function addNote(nodeId: NodeId, text: string): Promise<ApiResult<NoteDto>> {
	return requestJson({
		method: 'POST',
		path: fillPath(API_PATHS.nodeNotes, { nodeId }),
		schema: noteSchema,
		body: { text },
	});
}

export function deleteNote(noteId: NoteId): Promise<ApiResult<null>> {
	return requestJson({ method: 'DELETE', path: fillPath(API_PATHS.note, { noteId }), schema: noContentSchema });
}

function listNotes(nodeId: NodeId): Promise<ApiResult<NoteList>> {
	return getJson(fillPath(API_PATHS.nodeNotes, { nodeId }), noteListSchema);
}
