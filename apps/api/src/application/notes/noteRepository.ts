import type { NodeId, NoteId, UserId } from '@archeion/shared';

export type Note = {
	readonly id: NoteId;
	readonly text: string;
	readonly createdAt: Date;
};

export type AddedNote =
	{ readonly status: 'added'; readonly note: Note } | { readonly status: 'nodeNotFound' } | { readonly status: 'full' };

export interface NoteRepository {
	// Newest first; null when the item is not the owner's, outside the trash.
	list(ownerId: UserId, nodeId: NodeId): Promise<ReadonlyArray<Note> | null>;
	// One statement checks the item and the limit as it writes, so two at once cannot pass it.
	add(ownerId: UserId, nodeId: NodeId, text: string, maxNotes: number): Promise<AddedNote>;
	// False when there was no such note of the owner.
	remove(ownerId: UserId, noteId: NoteId): Promise<boolean>;
}
