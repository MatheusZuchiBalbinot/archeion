import { z } from 'zod';

export type NoteId = z.infer<typeof noteIdSchema>;

export type NoteDto = z.infer<typeof noteSchema>;

export type NoteList = z.infer<typeof noteListSchema>;

export type NoteRequest = z.input<typeof noteRequestSchema>;

// A few paragraphs: a note, not a document of its own.
export const MAX_NOTE_LENGTH = 2000;
// Enough for an item's story; past this the list stops being read.
export const MAX_NOTES_PER_NODE = 100;

export const noteIdSchema = z.uuid().brand<'NoteId'>();

export const noteRequestSchema = z.object({ text: z.string().trim().min(1).max(MAX_NOTE_LENGTH) });

// What the owner wrote down about an item, for themselves.
export const noteSchema = z.object({ id: noteIdSchema, text: z.string(), createdAt: z.iso.datetime() });

// Newest first.
export const noteListSchema = z.object({ items: z.array(noteSchema) });

export const noteParamsSchema = z.object({ noteId: noteIdSchema });
