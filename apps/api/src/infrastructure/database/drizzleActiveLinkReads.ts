import { and, asc, eq } from 'drizzle-orm';

import {
	albumLinkIdSchema,
	collectionIdSchema,
	folderLinkIdSchema,
	shareLinkIdSchema,
	uploadLinkIdSchema,
	type UserId,
} from '@archeion/shared';

import type {
	ActiveAlbum,
	ActiveFolderLink,
	ActiveLinkReads,
	ActiveShare,
	ActiveUploadLink,
} from '../../application/links/activeLinkReads';
import { isVisible, ownedBy } from './access';
import type { Database } from './database';
import { isActiveShareLink } from './drizzleShareLinkRepository';
import { isOpenLink } from './linkRows';
import { toNodeId } from './rowMapping';
import { albumLinks, collections, folderLinks, nodes, shareLinks, uploadLinks } from './schema';

export function createActiveLinkReads(database: Database): ActiveLinkReads {
	return { listShares, listUploadLinks, listAlbums, listFolderLinks };

	async function listShares(ownerId: UserId): Promise<ReadonlyArray<ActiveShare>> {
		const rows = await database
			.select({
				id: shareLinks.id,
				fileId: nodes.id,
				fileName: nodes.name,
				accessCount: shareLinks.accessCount,
				maxAccesses: shareLinks.maxAccesses,
				expiresAt: shareLinks.expiresAt,
				passwordHash: shareLinks.passwordHash,
			})
			.from(shareLinks)
			.innerJoin(nodes, eq(nodes.id, shareLinks.nodeId))
			.where(and(ownedBy(ownerId, shareLinks.ownerId), isActiveShareLink, isVisible))
			.orderBy(asc(shareLinks.expiresAt), asc(shareLinks.id));

		return rows.map((row) => ({
			id: shareLinkIdSchema.parse(row.id),
			file: { id: toNodeId(row.fileId), name: row.fileName },
			accessCount: row.accessCount,
			maxAccesses: row.maxAccesses,
			expiresAt: row.expiresAt,
			hasPassword: row.passwordHash !== null,
		}));
	}

	async function listUploadLinks(ownerId: UserId): Promise<ReadonlyArray<ActiveUploadLink>> {
		const rows = await database
			.select({
				id: uploadLinks.id,
				folderId: nodes.id,
				folderName: nodes.name,
				folderParentId: nodes.parentId,
				filesReceived: uploadLinks.filesReceived,
				maxFiles: uploadLinks.maxFiles,
				expiresAt: uploadLinks.expiresAt,
				passwordHash: uploadLinks.passwordHash,
			})
			.from(uploadLinks)
			.innerJoin(nodes, eq(nodes.id, uploadLinks.folderId))
			.where(and(ownedBy(ownerId, uploadLinks.ownerId), isOpenLink(uploadLinks), isVisible))
			.orderBy(asc(uploadLinks.expiresAt), asc(uploadLinks.id));

		return rows.map((row) => ({
			id: uploadLinkIdSchema.parse(row.id),
			folder: { id: toNodeId(row.folderId), name: row.folderName, isRoot: row.folderParentId === null },
			filesReceived: row.filesReceived,
			maxFiles: row.maxFiles,
			expiresAt: row.expiresAt,
			hasPassword: row.passwordHash !== null,
		}));
	}

	async function listAlbums(ownerId: UserId): Promise<ReadonlyArray<ActiveAlbum>> {
		const rows = await database
			.select({
				id: albumLinks.id,
				collectionId: collections.id,
				collectionName: collections.name,
				accessCount: albumLinks.accessCount,
				expiresAt: albumLinks.expiresAt,
				passwordHash: albumLinks.passwordHash,
			})
			.from(albumLinks)
			.innerJoin(collections, eq(collections.id, albumLinks.collectionId))
			.where(and(ownedBy(ownerId, albumLinks.ownerId), isOpenLink(albumLinks)))
			.orderBy(asc(albumLinks.expiresAt), asc(albumLinks.id));

		return rows.map((row) => ({
			id: albumLinkIdSchema.parse(row.id),
			collection: { id: collectionIdSchema.parse(row.collectionId), name: row.collectionName },
			accessCount: row.accessCount,
			expiresAt: row.expiresAt,
			hasPassword: row.passwordHash !== null,
		}));
	}

	async function listFolderLinks(ownerId: UserId): Promise<ReadonlyArray<ActiveFolderLink>> {
		const rows = await database
			.select({
				id: folderLinks.id,
				folderId: nodes.id,
				folderName: nodes.name,
				folderParentId: nodes.parentId,
				accessCount: folderLinks.accessCount,
				expiresAt: folderLinks.expiresAt,
				passwordHash: folderLinks.passwordHash,
			})
			.from(folderLinks)
			.innerJoin(nodes, eq(nodes.id, folderLinks.folderId))
			.where(and(ownedBy(ownerId, folderLinks.ownerId), isOpenLink(folderLinks), isVisible))
			.orderBy(asc(folderLinks.expiresAt), asc(folderLinks.id));

		return rows.map((row) => ({
			id: folderLinkIdSchema.parse(row.id),
			folder: { id: toNodeId(row.folderId), name: row.folderName, isRoot: row.folderParentId === null },
			accessCount: row.accessCount,
			expiresAt: row.expiresAt,
			hasPassword: row.passwordHash !== null,
		}));
	}
}
