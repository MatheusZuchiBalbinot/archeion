import { and, asc, desc, eq, exists, lt, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';

import type { StorageTotals, UserId } from '@archeion/shared';

import type { LocatedEntry } from '../../application/shared/located';
import type { FolderSpace, StorageReads } from '../../application/views/storageReads';
import { isVisible, notTrashed, notTrashedIn, ownedBy, ownedIn } from './access';
import type { Database } from './database';
import { selectLocated, toUnsortedEntry } from './locatedRows';
import { toNodeId } from './rowMapping';
import { fileContents, nodes } from './schema';

// Rows of the space query, which Drizzle returns untyped and in snake_case. Sums come back as text.
const folderSpaceRowSchema = z.object({ folder_id: z.string().nullable(), folder_name: z.string().nullable(), bytes: z.coerce.number() });

const storageTotalsRowSchema = z.object({
	copies_bytes: z.coerce.number(),
	copies_files: z.coerce.number(),
	stale_bytes: z.coerce.number(),
	stale_files: z.coerce.number(),
});

export function createStorageReads(database: Database): StorageReads {
	return { listLargestFiles, listStaleFiles, listUnreadableFiles, listPossibleDuplicates, spaceByTopFolder, storageTotals };

	async function listLargestFiles(ownerId: UserId, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>> {
		const rows = await selectLocated(database)
			.where(and(ownedBy(ownerId), eq(nodes.kind, 'file'), isVisible))
			.orderBy(desc(nodes.sizeBytes), asc(nodes.nameKey), asc(nodes.id))
			.limit(limit);

		return rows.map(toUnsortedEntry);
	}

	async function listStaleFiles(ownerId: UserId, unchangedSince: Date, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>> {
		const rows = await selectLocated(database)
			.where(and(ownedBy(ownerId), eq(nodes.kind, 'file'), isVisible, lt(nodes.updatedAt, unchangedSince)))
			.orderBy(desc(nodes.sizeBytes), asc(nodes.nameKey), asc(nodes.id))
			.limit(limit);

		return rows.map(toUnsortedEntry);
	}

	// Read from the current content only: a row kept for an older version says nothing of this one.
	async function listUnreadableFiles(ownerId: UserId, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>> {
		const isUnreadable = exists(
			database
				.select({ nodeId: fileContents.nodeId })
				.from(fileContents)
				.where(and(eq(fileContents.nodeId, nodes.id), eq(fileContents.storageKey, nodes.storageKey), eq(fileContents.status, 'unreadable'))),
		);
		const rows = await selectLocated(database)
			.where(and(ownedBy(ownerId), eq(nodes.kind, 'file'), isVisible, isUnreadable))
			.orderBy(desc(nodes.sizeBytes), asc(nodes.nameKey), asc(nodes.id))
			.limit(limit);

		return rows.map(toUnsortedEntry);
	}

	async function listPossibleDuplicates(ownerId: UserId, limit: number): Promise<ReadonlyArray<LocatedEntry<null>>> {
		const twin = alias(nodes, 'twin');
		const hasTwin = exists(
			database
				.select({ id: twin.id })
				.from(twin)
				.where(
					and(
						ownedBy(ownerId, twin.ownerId),
						eq(twin.kind, 'file'),
						eq(twin.status, 'ready'),
						notTrashed(twin.deletedAt),
						eq(twin.nameKey, nodes.nameKey),
						eq(twin.sizeBytes, nodes.sizeBytes),
						sql`${twin.id} <> ${nodes.id}`,
					),
				),
		);
		const rows = await selectLocated(database)
			.where(and(ownedBy(ownerId), eq(nodes.kind, 'file'), isVisible, hasTwin))
			.orderBy(desc(nodes.sizeBytes), asc(nodes.nameKey), asc(nodes.id))
			.limit(limit);

		return rows.map(toUnsortedEntry);
	}

	async function spaceByTopFolder(ownerId: UserId, limit: number): Promise<ReadonlyArray<FolderSpace>> {
		// Each folder at the root with everything under it, then the root's own files on their own. The
		// walk goes down through folders only and adds each folder's files by their parent: walking
		// through files too would look up the children of every file, which has none.
		const result = await database.execute(sql`
			with recursive under_top as (
				select top.id as top_id, top.id as folder_id
				from nodes top
				join nodes root on root.id = top.parent_id and root.parent_id is null
				where ${ownedIn('top', ownerId)} and top.kind = 'folder' and ${notTrashedIn('top')}
				union all
				select under_top.top_id, child.id
				from nodes child
				join under_top on child.parent_id = under_top.folder_id
				where child.kind = 'folder' and ${notTrashedIn('child')}
			),
			bytes_by_parent as (
				select file.parent_id, sum(file.size_bytes) as bytes
				from nodes file
				where ${ownedIn('file', ownerId)} and file.kind = 'file' and file.status = 'ready' and ${notTrashedIn('file')}
				group by file.parent_id
			)
			select top.id as folder_id, top.name as folder_name, coalesce(sum(bytes_by_parent.bytes), 0) as bytes
			from under_top
			join nodes top on top.id = under_top.top_id
			left join bytes_by_parent on bytes_by_parent.parent_id = under_top.folder_id
			group by top.id, top.name
			union all
			select null, null, coalesce(sum(file.size_bytes), 0)
			from nodes file
			join nodes root on root.id = file.parent_id and root.parent_id is null
			where ${ownedIn('file', ownerId)} and file.kind = 'file' and file.status = 'ready' and ${notTrashedIn('file')}
			order by bytes desc
			limit ${limit}
		`);

		return result.rows.map(parseFolderSpaceRow).filter((space) => space.bytes > 0);
	}

	async function storageTotals(ownerId: UserId, unchangedSince: Date): Promise<StorageTotals> {
		// Copies by the same rule as listPossibleDuplicates: a name (ignoring case) and a size in common.
		const result = await database.execute(sql`
			with file as (
				select name_key, size_bytes, updated_at
				from nodes
				where ${ownedIn('nodes', ownerId)} and kind = 'file' and status = 'ready' and ${notTrashedIn('nodes')}
			),
			copies as (
				select size_bytes, count(*) - 1 as extra
				from file
				group by name_key, size_bytes
				having count(*) > 1
			)
			select
				(select coalesce(sum(size_bytes * extra), 0) from copies) as copies_bytes,
				(select coalesce(sum(extra), 0) from copies) as copies_files,
				(select coalesce(sum(size_bytes), 0) from file where updated_at < ${unchangedSince}) as stale_bytes,
				(select count(*) from file where updated_at < ${unchangedSince}) as stale_files
		`);
		const row = storageTotalsRowSchema.parse(result.rows[0]);

		return { copiesBytes: row.copies_bytes, copiesFiles: row.copies_files, staleBytes: row.stale_bytes, staleFiles: row.stale_files };
	}
}

function parseFolderSpaceRow(row: unknown): FolderSpace {
	const { folder_id: folderId, folder_name: folderName, bytes } = folderSpaceRowSchema.parse(row);
	const folder = folderId === null || folderName === null ? null : { id: toNodeId(folderId), name: folderName, isRoot: false };

	return { folder, bytes };
}
