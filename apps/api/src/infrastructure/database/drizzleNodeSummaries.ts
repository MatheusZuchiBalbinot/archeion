import { and, count, eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import type { NodeId, UserId } from '@archeion/shared';

import type { ContentDigest, FileSummary, FolderSummary, NodeSummaries } from '../../application/views/nodeSummaries';
import { STATUS } from '../../constants/archeion';
import { isVisible, notTrashedIn, reachableBy } from './access';
import type { Database } from './database';
import { isActiveShareLink } from './drizzleShareLinkRepository';
import { fileContents, fileVersions, nodes, shareLinks } from './schema';

// Enough of the text for an excerpt, without carrying a whole book out of the database.
const TEXT_START_LENGTH = 2000;
// The "[page N]" and "[slide N]" lines the reader adds are not words of the file.
const withoutMarkers = sql`regexp_replace(${fileContents.text}, '^\\[(?:page|slide) \\d+\\]$', '', 'gn')`;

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
			.where(and(eq(nodes.id, folderId), reachableBy(ownerId), eq(nodes.kind, 'folder'), isVisible));

		if (folder === undefined) {
			return null;
		}

		const result = await database.execute(sql`
			with recursive under as (
				select child.id, child.kind, child.size_bytes, child.status, 1 as depth
				from nodes child
				where child.parent_id = ${folderId} and ${notTrashedIn('child')}
				union all
				select child.id, child.kind, child.size_bytes, child.status, under.depth + 1
				from nodes child
				join under on child.parent_id = under.id
				where ${notTrashedIn('child')}
			)
			select
				count(*) filter (where depth = 1 and (kind = 'folder' or status = 'ready')) as child_count,
				count(*) filter (where kind = 'folder') as folder_count,
				count(*) filter (where kind = 'file' and status = 'ready') as file_count,
				coalesce(sum(size_bytes) filter (where kind = 'file' and status = 'ready'), 0) as total_bytes
			from under
		`);
		const row = folderSummaryRowSchema.parse(result.rows[0]);

		return { childCount: row.child_count, folderCount: row.folder_count, fileCount: row.file_count, totalBytes: row.total_bytes };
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
			.where(and(eq(nodes.id, fileId), reachableBy(ownerId), eq(nodes.kind, 'file'), isVisible));

		if (row === undefined || row.contentType === null) {
			return null;
		}

		const [versions] = await database.select({ total: count() }).from(fileVersions).where(eq(fileVersions.fileId, fileId));
		const [links] = await database
			.select({ total: count() })
			.from(shareLinks)
			.where(and(eq(shareLinks.nodeId, fileId), isActiveShareLink));
		const content = toContentDigest(row);

		return { contentType: row.contentType, versionCount: versions?.total ?? 0, activeLinkCount: links?.total ?? 0, content };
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
