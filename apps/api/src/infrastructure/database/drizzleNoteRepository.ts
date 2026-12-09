import { and, count, desc, eq } from 'drizzle-orm';

import { noteIdSchema, type NodeId, type NoteId, type UserId } from '@archeion/shared';

import type { AddedNote, Note, NoteRepository } from '../../application/notes/noteRepository';
import { isVisible, ownedBy, reachableBy } from './access';
import type { Database } from './database';
import { firstRow } from './rowMapping';
import { nodeNotes, nodes } from './schema';

export function createNoteRepository(database: Database): NoteRepository {
	return { list, add, remove };

	async function list(ownerId: UserId, nodeId: NodeId): Promise<ReadonlyArray<Note> | null> {
		if (!(await isOwnVisibleNode(ownerId, nodeId))) {
			return null;
		}

		const rows = await database
			.select({ id: nodeNotes.id, text: nodeNotes.text, createdAt: nodeNotes.createdAt })
			.from(nodeNotes)
			.where(and(ownedBy(ownerId, nodeNotes.ownerId), eq(nodeNotes.nodeId, nodeId)))
			.orderBy(desc(nodeNotes.createdAt), desc(nodeNotes.id));

		return rows.map((row) => ({ ...row, id: noteIdSchema.parse(row.id) }));
	}

	function add(ownerId: UserId, nodeId: NodeId, text: string, maxNotes: number): Promise<AddedNote> {
		return database.transaction(async (transaction) => {
			// The item's row, locked: two notes at once on the last free place count one after the other,
			// as a count alone in the insert would see neither and let both in.
			const isOwnNode = and(eq(nodes.id, nodeId), reachableBy(ownerId), isVisible);
			const [node] = await transaction.select({ id: nodes.id }).from(nodes).where(isOwnNode).for('update');

			if (node === undefined) {
				return { status: 'nodeNotFound' };
			}

			const notes = firstRow(
				await transaction.select({ total: count() }).from(nodeNotes).where(eq(nodeNotes.nodeId, nodeId)),
				'Counting the notes',
			);
			const isFull = notes.total >= maxNotes;

			if (isFull) {
				return { status: 'full' };
			}

			const row = firstRow(
				await transaction
					.insert(nodeNotes)
					.values({ ownerId, nodeId, text })
					.returning({ id: nodeNotes.id, text: nodeNotes.text, createdAt: nodeNotes.createdAt }),
				'Inserting the note',
			);

			return { status: 'added', note: { ...row, id: noteIdSchema.parse(row.id) } };
		});
	}

	async function remove(ownerId: UserId, noteId: NoteId): Promise<boolean> {
		const removed = await database
			.delete(nodeNotes)
			.where(and(eq(nodeNotes.id, noteId), ownedBy(ownerId, nodeNotes.ownerId)))
			.returning({ id: nodeNotes.id });

		return removed.length > 0;
	}

	async function isOwnVisibleNode(ownerId: UserId, nodeId: NodeId): Promise<boolean> {
		const [row] = await database
			.select({ id: nodes.id })
			.from(nodes)
			.where(and(eq(nodes.id, nodeId), reachableBy(ownerId), isVisible));

		return row !== undefined;
	}
}
