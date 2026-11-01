import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import { noteIdSchema, type NodeId, type NoteId, type UserId } from '@archeion/shared';

import type { AddedNote, Note, NoteRepository } from '../../application/notes/noteRepository';
import type { Database } from './database';
import { isVisible } from './drizzleNodeRepository';
import { nodeNotes, nodes } from './schema';

const insertedRowSchema = z.object({ id: z.string(), text: z.string(), created_at: z.coerce.date() });

export function createNoteRepository(database: Database): NoteRepository {
	return { list, add, remove };

	async function list(ownerId: UserId, nodeId: NodeId): Promise<ReadonlyArray<Note> | null> {
		if (!(await isOwnVisibleNode(ownerId, nodeId))) {
			return null;
		}

		const rows = await database
			.select({ id: nodeNotes.id, text: nodeNotes.text, createdAt: nodeNotes.createdAt })
			.from(nodeNotes)
			.where(and(eq(nodeNotes.ownerId, ownerId), eq(nodeNotes.nodeId, nodeId)))
			.orderBy(desc(nodeNotes.createdAt), desc(nodeNotes.id));

		return rows.map((row) => ({ ...row, id: noteIdSchema.parse(row.id) }));
	}

	async function add(ownerId: UserId, nodeId: NodeId, text: string, maxNotes: number): Promise<AddedNote> {
		if (!(await isOwnVisibleNode(ownerId, nodeId))) {
			return { status: 'nodeNotFound' };
		}

		// The insert of a select writes only below the limit: the check and the write are one statement.
		const result = await database.execute(sql`
			insert into ${nodeNotes} (owner_id, node_id, text)
			select ${ownerId}::uuid, ${nodeId}::uuid, ${text}
			where (select count(*) from ${nodeNotes} where node_id = ${nodeId}::uuid) < ${maxNotes}
			returning id, text, created_at
		`);
		const [row] = result.rows;

		if (row === undefined) {
			return { status: 'full' };
		}

		const inserted = insertedRowSchema.parse(row);

		return { status: 'added', note: { id: noteIdSchema.parse(inserted.id), text: inserted.text, createdAt: inserted.created_at } };
	}

	async function remove(ownerId: UserId, noteId: NoteId): Promise<boolean> {
		const removed = await database
			.delete(nodeNotes)
			.where(and(eq(nodeNotes.id, noteId), eq(nodeNotes.ownerId, ownerId)))
			.returning({ id: nodeNotes.id });

		return removed.length > 0;
	}

	async function isOwnVisibleNode(ownerId: UserId, nodeId: NodeId): Promise<boolean> {
		const [row] = await database
			.select({ id: nodes.id })
			.from(nodes)
			.where(and(eq(nodes.id, nodeId), eq(nodes.ownerId, ownerId), isVisible));

		return row !== undefined;
	}
}
