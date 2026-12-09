import { and, count, eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import { NODE_KIND, type NodeId, type UserId } from '@archeion/shared';

import type { ContentDigest, FileSummary, FolderSummary, NodeSummaries } from '../../application/views/nodeSummaries';
import { STATUS } from '../../constants/archeion';
import { isVisible, notTrashedIn, reachableBy } from './access';
import { withoutPageMarkers } from './contentText';
import type { Database } from './database';
import { isActiveShareLink } from './drizzleShareLinkRepository';
import { firstRow } from './rowMapping';
import { fileContents, fileVersions, nodes, shareLinks } from './schema';

// Enough of the text for an excerpt, without carrying a whole book out of the database.
const TEXT_START_LENGTH = 2000;
const withoutMarkers = withoutPageMarkers(fileContents.text);

// The recursive query comes back untyped, in snake_case, with sums and counts as strings.
const folderSummaryRowSchema = z.object({
	child_count: z.coerce.number(),
	folder_count: z.coerce.number(),
	file_count: z.coerce.number(),
	total_bytes: z.coerce.number(),
});

type ContentRow = {
	readonly contentStatus: 'ready' | 'unreadable' | 'failed' | null;
	readonly textStart: string | null;
	readonly wordCount: number | null;
	readonly pageCount: number | null;
	readonly slideCount: number | null;
	readonly takenAt: Date | null;
};

export function createNodeSummaries(database: Database): NodeSummaries {
	return { summarizeFolder, summarizeFile };

	async function summarizeFolder(ownerId: UserId, folderId: NodeId): Promise<FolderSummary | null> {
		const [folder] = await database
			.select({ id: nodes.id })
			.from(nodes)
			.where(and(eq(nodes.id, folderId), reachableBy(ownerId), eq(nodes.kind, NODE_KIND.folder), isVisible));

		if (folder === undefined) {
			return null;
		}

		// The walk goes down through folders only, and each folder's files are then read by their parent:
		// walking through files too would look up the children of every file, which has none.
		const result = await database.execute(sql`
			with recursive folder as (
				select child.id, 1 as depth
				from nodes child
				where child.parent_id = ${folderId} and child.kind = 'folder' and ${notTrashedIn('child')}
				union all
				select child.id, folder.depth + 1
				from nodes child
				join folder on child.parent_id = folder.id
				where child.kind = 'folder' and ${notTrashedIn('child')}
			),
			file as (
				select child.parent_id, child.size_bytes
				from nodes child
				join (select id from folder union all select ${folderId}::uuid) holder on child.parent_id = holder.id
				where child.kind = 'file' and child.status = 'ready' and ${notTrashedIn('child')}
			)
			select
				(select count(*) from folder where depth = 1) + (select count(*) from file where parent_id = ${folderId}) as child_count,
				(select count(*) from folder) as folder_count,
				(select count(*) from file) as file_count,
				(select coalesce(sum(size_bytes), 0) from file) as total_bytes
		`);
		const row = folderSummaryRowSchema.parse(result.rows[0]);

		return {
			childCount: row.child_count,
			folderCount: row.folder_count,
			fileCount: row.file_count,
			totalBytes: row.total_bytes,
		};
	}

	async function summarizeFile(ownerId: UserId, fileId: NodeId): Promise<FileSummary | null> {
		// Read from the file's current content only: a new version makes the old reading stale.
		const isCurrentContent = and(eq(fileContents.nodeId, nodes.id), eq(fileContents.storageKey, nodes.storageKey));
		const columns = {
			contentType: nodes.contentType,
			contentStatus: fileContents.status,
			textStart: sql<string>`left(${fileContents.text}, ${TEXT_START_LENGTH})`,
			wordCount: sql<number>`regexp_count(${withoutMarkers}, '\\S+')::int`,
			pageCount: sql<number>`regexp_count(${fileContents.text}, '^\\[page \\d+\\]$', 1, 'n')::int`,
			slideCount: sql<number>`regexp_count(${fileContents.text}, '^\\[slide \\d+\\]$', 1, 'n')::int`,
			takenAt: fileContents.takenAt,
		};
		const [row] = await database
			.select(columns)
			.from(nodes)
			.leftJoin(fileContents, isCurrentContent)
			.where(and(eq(nodes.id, fileId), reachableBy(ownerId), eq(nodes.kind, NODE_KIND.file), isVisible));

		if (row === undefined || row.contentType === null) {
			return null;
		}

		const versions = firstRow(
			await database.select({ total: count() }).from(fileVersions).where(eq(fileVersions.fileId, fileId)),
			'Counting the versions',
		);
		const links = firstRow(
			await database
				.select({ total: count() })
				.from(shareLinks)
				.where(and(eq(shareLinks.nodeId, fileId), isActiveShareLink)),
			'Counting the active share links',
		);
		const content = toContentDigest(row);

		return { contentType: row.contentType, versionCount: versions.total, activeLinkCount: links.total, content };
	}
}

function toContentDigest(row: ContentRow): ContentDigest {
	if (row.contentStatus === null) {
		return { status: 'unread' };
	}

	if (row.contentStatus !== STATUS.ready) {
		return { status: 'unreadable' };
	}

	return {
		status: 'ready',
		textStart: row.textStart ?? '',
		wordCount: row.wordCount ?? 0,
		pageCount: row.pageCount ?? 0,
		slideCount: row.slideCount ?? 0,
		takenAt: row.takenAt,
	};
}
