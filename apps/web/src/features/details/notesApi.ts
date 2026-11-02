import { z } from 'zod';

import { API_PATHS, fillApiPath, noteListSchema, noteSchema, type NoteDto, type NoteList } from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from '@/api/client';

const noContentSchema = z.null();

export function listNotes(nodeId: string): Promise<ApiResult<NoteList>> {
	return getJson(fillApiPath(API_PATHS.nodeNotes, { nodeId }), noteListSchema);
}

export function addNote(nodeId: string, text: string): Promise<ApiResult<NoteDto>> {
	return requestJson({ method: 'POST', path: fillApiPath(API_PATHS.nodeNotes, { nodeId }), schema: noteSchema, body: { text } });
}

export function deleteNote(noteId: string): Promise<ApiResult<null>> {
	return requestJson({ method: 'DELETE', path: fillApiPath(API_PATHS.note, { noteId }), schema: noContentSchema });
}
