import { and, asc, desc, eq, gt, lt, sql } from 'drizzle-orm';

import { collectionIdSchema, type UserId } from '@archeion/shared';

import type {
	AlbumOpenings,
	EndingUploadLink,
	ExpiringLink,
	FilesReceived,
	LinkOpenings,
	NotificationReads,
} from '../../application/notifications/notificationReads';
import { isVisible, ownedBy, reachableBy } from './access';
import type { Database } from './database';
import { isActiveShareLink } from './drizzleShareLinkRepository';
import { isOpenLink } from './linkRows';
import { locatedColumns, location, toUnsortedEntry } from './locatedRows';
import { toNodeId } from './rowMapping';
import { albumLinks, albumOpenings, collections, nodeEvents, nodes, shareLinks, uploadLinks } from './schema';

type FilesReceivedRow = {
	readonly folderId: string;
	readonly folderName: string;
	readonly folderParentId: string | null;
	readonly files: number;
	readonly lastAt: Date;
};

export function createNotificationReads(database: Database): NotificationReads {
	return { listLinkOpenings, listFilesReceived, listAlbumOpenings, listExpiringLinks, listEndingUploadLinks };

	async function listLinkOpenings(ownerId: UserId, since: Date, limit: number): Promise<ReadonlyArray<LinkOpenings>> {
		const openings = sql<number>`count(${nodeEvents.id})::int`;
		const lastAt = sql<Date>`max(${nodeEvents.createdAt})`.mapWith(nodeEvents.createdAt);
		const rows = await database
			.select({ ...locatedColumns, openings, lastAt })
			.from(nodeEvents)
			.innerJoin(nodes, eq(nodes.id, nodeEvents.nodeId))
			.innerJoin(location, eq(location.id, nodes.parentId))
			.where(and(ownedBy(ownerId, nodeEvents.ownerId), eq(nodeEvents.kind, 'link_opened'), gt(nodeEvents.createdAt, since), isVisible))
			.groupBy(nodes.id, location.id)
			.orderBy(desc(lastAt))
			.limit(limit);

		return rows.map((row) => ({ ...toUnsortedEntry(row), count: row.openings, lastAt: row.lastAt }));
	}

	// Counted from the openings of the period, as the notices of links are.
	async function listAlbumOpenings(ownerId: UserId, since: Date, limit: number): Promise<ReadonlyArray<AlbumOpenings>> {
		const openings = sql<number>`count(${albumOpenings.id})::int`;
		const lastAt = sql<Date>`max(${albumOpenings.openedAt})`.mapWith(albumOpenings.openedAt);
		const rows = await database
			.select({ id: collections.id, name: collections.name, openings, lastAt })
			.from(albumOpenings)
			.innerJoin(albumLinks, eq(albumLinks.id, albumOpenings.albumLinkId))
			.innerJoin(collections, eq(collections.id, albumLinks.collectionId))
			.where(and(ownedBy(ownerId, albumOpenings.ownerId), gt(albumOpenings.openedAt, since)))
			.groupBy(collections.id)
			.orderBy(desc(lastAt))
			.limit(limit);

		return rows.map((row) => ({ collection: { id: collectionIdSchema.parse(row.id), name: row.name }, count: row.openings, lastAt: row.lastAt }));
	}

	async function listFilesReceived(ownerId: UserId, since: Date, limit: number): Promise<ReadonlyArray<FilesReceived>> {
		const files = sql<number>`count(${nodeEvents.id})::int`;
		const lastAt = sql<Date>`max(${nodeEvents.createdAt})`.mapWith(nodeEvents.createdAt);
		const rows = await database
			.select({ folderId: location.id, folderName: location.name, folderParentId: location.parentId, files, lastAt })
			.from(nodeEvents)
			.innerJoin(nodes, eq(nodes.id, nodeEvents.nodeId))
			.innerJoin(location, eq(location.id, nodes.parentId))
			.where(and(ownedBy(ownerId, nodeEvents.ownerId), eq(nodeEvents.kind, 'received'), gt(nodeEvents.createdAt, since), isVisible))
			.groupBy(location.id)
			.orderBy(desc(lastAt))
			.limit(limit);

		return rows.map(toFilesReceived);
	}

	async function listExpiringLinks(ownerId: UserId, before: Date, limit: number): Promise<ReadonlyArray<ExpiringLink>> {
		const expiresAt = sql<Date>`min(${shareLinks.expiresAt})`.mapWith(shareLinks.expiresAt);
		const isEndingLink = and(eq(shareLinks.nodeId, nodes.id), isActiveShareLink, lt(shareLinks.expiresAt, before));
		const rows = await database
			.select({ ...locatedColumns, expiresAt })
			.from(nodes)
			.innerJoin(location, eq(location.id, nodes.parentId))
			.innerJoin(shareLinks, isEndingLink)
			.where(and(reachableBy(ownerId), isVisible))
			.groupBy(nodes.id, location.id)
			.orderBy(asc(expiresAt))
			.limit(limit);

		return rows.map((row) => ({ ...toUnsortedEntry(row), expiresAt: row.expiresAt }));
	}

	// A request for files still open, its folder outside the trash, ending before the date.
	async function listEndingUploadLinks(ownerId: UserId, before: Date, limit: number): Promise<ReadonlyArray<EndingUploadLink>> {
		const isWorking = and(isOpenLink(uploadLinks), lt(uploadLinks.filesReceived, uploadLinks.maxFiles), lt(uploadLinks.expiresAt, before));
		const columns = {
			folderId: nodes.id,
			folderName: nodes.name,
			folderParentId: nodes.parentId,
			filesReceived: uploadLinks.filesReceived,
			expiresAt: uploadLinks.expiresAt,
		};
		const rows = await database
			.select(columns)
			.from(uploadLinks)
			.innerJoin(nodes, eq(nodes.id, uploadLinks.folderId))
			.where(and(reachableBy(ownerId), isVisible, isWorking))
			.orderBy(asc(uploadLinks.expiresAt))
			.limit(limit);

		return rows.map((row) => ({
			folder: { id: toNodeId(row.folderId), name: row.folderName, isRoot: row.folderParentId === null },
			filesReceived: row.filesReceived,
			expiresAt: row.expiresAt,
		}));
	}
}

function toFilesReceived(row: FilesReceivedRow): FilesReceived {
	const folder = { id: toNodeId(row.folderId), name: row.folderName, isRoot: row.folderParentId === null };

	return { folder, count: row.files, lastAt: row.lastAt };
}
