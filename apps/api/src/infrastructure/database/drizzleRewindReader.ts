import { sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';

import { fileVersionIdSchema, nodeIdSchema, trashBatchIdSchema } from '@archeion/shared';

import type { ContentRewind, RewindItem, RewindQuery, RewindReader, TrashRewind } from '../../application/rewind/rewindReader';
import { notTrashedIn, ownedIn, reachableIn } from './access';
import type { Database } from './database';

// Rows of the raw queries, untyped and in snake_case.
const itemRowSchema = z.object({ id: nodeIdSchema, name: z.string(), kind: z.enum(['folder', 'file']) });
const contentRowSchema = itemRowSchema.extend({ version_id: fileVersionIdSchema });
const trashRowSchema = itemRowSchema.extend({ batch_id: trashBatchIdSchema });

export function createRewindReader(database: Database): RewindReader {
	return { listContentChanges, listCreatedSince, listTrashedSince };

	async function listContentChanges(query: RewindQuery): Promise<ReadonlyArray<ContentRewind>> {
		// The current content's start: its last new version, or the file's creation. Past the moment,
		// the version current then is the newest that had started by it.
		const result = await database.execute(sql`
			${subtreeOf(query)}
			select n.id, n.name, n.kind, v.id as version_id
			from under u
			join nodes n on n.id = u.id
			join lateral (
				select fv.id from file_versions fv
				where fv.file_id = n.id and fv.created_at <= ${query.at.toISOString()}::timestamptz
				order by fv.created_at desc, fv.id desc
				limit 1
			) v on true
			where n.kind = 'file' and n.status = 'ready' and n.created_at <= ${query.at.toISOString()}::timestamptz
				and coalesce(
					(select max(e.created_at) from node_events e where e.node_id = n.id and e.kind = 'updated'),
					n.created_at
				) > ${query.at.toISOString()}::timestamptz
			order by n.name_key, n.id
			limit ${query.limit}
		`);

		return result.rows.map(toContentRewind);
	}

	async function listCreatedSince(query: RewindQuery): Promise<ReadonlyArray<RewindItem>> {
		const result = await database.execute(sql`
			${subtreeOf(query)}
			select n.id, n.name, n.kind
			from under u
			join nodes n on n.id = u.id
			left join nodes parent on parent.id = n.parent_id
			where n.created_at > ${query.at.toISOString()}::timestamptz
				and (n.kind = 'folder' or n.status = 'ready')
				and (n.parent_id = ${query.folderId} or parent.created_at <= ${query.at.toISOString()}::timestamptz)
			order by n.kind_order, n.name_key, n.id
			limit ${query.limit}
		`);

		return result.rows.map((row) => itemRowSchema.parse(row));
	}

	async function listTrashedSince(query: RewindQuery): Promise<ReadonlyArray<TrashRewind>> {
		const result = await database.execute(sql`
			${subtreeOf(query)}
			select r.id, r.name, r.kind, b.id as batch_id
			from trash_batches b
			join nodes r on r.id = b.root_node_id
			where ${ownedIn('b', query.ownerId)}
				and b.trashed_at > ${query.at.toISOString()}::timestamptz
				and r.created_at <= ${query.at.toISOString()}::timestamptz
				and (r.parent_id = ${query.folderId} or r.parent_id in (select id from under))
			order by b.trashed_at desc, b.id
			limit ${query.limit}
		`);

		return result.rows.map(toTrashRewind);
	}
}

function toContentRewind(row: unknown): ContentRewind {
	const parsed = contentRowSchema.parse(row);

	return { id: parsed.id, name: parsed.name, kind: parsed.kind, versionId: parsed.version_id };
}

function toTrashRewind(row: unknown): TrashRewind {
	const parsed = trashRowSchema.parse(row);

	return { id: parsed.id, name: parsed.name, kind: parsed.kind, batchId: parsed.batch_id };
}

// The folder's items outside the trash, all the way down, as the `under` table of the query.
function subtreeOf(query: RewindQuery): SQL {
	return sql`
		with recursive under as (
			select child.id from nodes child
			where child.parent_id = ${query.folderId} and ${reachableIn('child', query.ownerId)} and ${notTrashedIn('child')}
			union all
			select child.id from nodes child
			join under on child.parent_id = under.id
			where ${notTrashedIn('child')}
		)
	`;
}
