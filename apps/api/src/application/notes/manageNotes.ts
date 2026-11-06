import { MAX_NOTES_PER_NODE, type NodeId, type NoteId, type UserId } from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import { NotesFullError, NotFoundError } from '../../domain/errors';
import { assertUnreachable } from '../../lib/assertUnreachable';
import type { Note, NoteRepository } from './noteRepository';

export type NodeNotesTarget = {
	readonly ownerId: UserId;
	readonly nodeId: NodeId;
};

export type AddNoteInput = NodeNotesTarget & {
	readonly text: string;
};

export type RemoveNoteInput = {
	readonly ownerId: UserId;
	readonly noteId: NoteId;
};

export type ManageNotes = {
	readonly list: (input: NodeNotesTarget) => Promise<ReadonlyArray<Note>>;
	readonly add: (input: AddNoteInput) => Promise<Note>;
	readonly remove: (input: RemoveNoteInput) => Promise<void>;
};

/**
 * The owner's notes on an item: list them, write one, delete one. Anything of someone else, or in
 * the trash, is a 404.
 */
export function buildManageNotes(notes: NoteRepository): ManageNotes {
	async function list(input: NodeNotesTarget): Promise<ReadonlyArray<Note>> {
		const found = await notes.list(input.ownerId, input.nodeId);

		if (found === null) {
			throw new NotFoundError('Node not found');
		}

		return found;
	}

	async function add(input: AddNoteInput): Promise<Note> {
		const added = await notes.add(input.ownerId, input.nodeId, input.text, MAX_NOTES_PER_NODE);

		switch (added.status) {
			case STATUS.added:
				return added.note;
			case STATUS.nodeNotFound:
				throw new NotFoundError('Node not found');
			case STATUS.full:
				throw new NotesFullError('The item has as many notes as it may');
			default:
				return assertUnreachable(added);
		}
	}

	async function remove(input: RemoveNoteInput): Promise<void> {
		const isRemoved = await notes.remove(input.ownerId, input.noteId);

		if (!isRemoved) {
			throw new NotFoundError('Note not found');
		}
	}

	return { list, add, remove };
}
