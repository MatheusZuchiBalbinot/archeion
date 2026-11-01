import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	nodeParamsSchema,
	noteListSchema,
	noteParamsSchema,
	noteRequestSchema,
	noteSchema,
	type NoteDto,
	type NoteList,
} from '@archeion/shared';

import type { ManageNotes } from '../../../application/notes/manageNotes';
import type { Note } from '../../../application/notes/noteRepository';
import { getCurrentUser } from '../session';

export type NoteRoutesOptions = {
	readonly manageNotes: ManageNotes;
};

type NodeRoute = { Params: z.output<typeof nodeParamsSchema> };
type AddRoute = NodeRoute & { Body: z.output<typeof noteRequestSchema> };
type NoteRoute = { Params: z.output<typeof noteParamsSchema> };

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

/**
 * The owner's notes on an item: list, write, delete. Registered inside a session scope.
 */
export async function noteRoutes(app: FastifyInstance, options: NoteRoutesOptions): Promise<void> {
	app.get<NodeRoute>(API_PATHS.nodeNotes, { schema: { params: nodeParamsSchema, response: { 200: noteListSchema } } }, handleList);
	app.post<AddRoute>(
		API_PATHS.nodeNotes,
		{ schema: { params: nodeParamsSchema, body: noteRequestSchema, response: { [HTTP_CREATED]: noteSchema } } },
		handleAdd,
	);
	app.delete<NoteRoute>(API_PATHS.note, { schema: { params: noteParamsSchema } }, handleRemove);

	async function handleList(request: FastifyRequest<NodeRoute>): Promise<NoteList> {
		const notes = await options.manageNotes.list({ ownerId: getCurrentUser(request).id, nodeId: request.params.nodeId });

		return { items: notes.map(toNoteDto) };
	}

	async function handleAdd(request: FastifyRequest<AddRoute>, reply: FastifyReply): Promise<NoteDto> {
		const note = await options.manageNotes.add({ ownerId: getCurrentUser(request).id, nodeId: request.params.nodeId, text: request.body.text });

		reply.code(HTTP_CREATED);

		return toNoteDto(note);
	}

	async function handleRemove(request: FastifyRequest<NoteRoute>, reply: FastifyReply): Promise<FastifyReply> {
		await options.manageNotes.remove({ ownerId: getCurrentUser(request).id, noteId: request.params.noteId });

		return reply.code(HTTP_NO_CONTENT).send();
	}
}

function toNoteDto(note: Note): NoteDto {
	return { id: note.id, text: note.text, createdAt: note.createdAt.toISOString() };
}
