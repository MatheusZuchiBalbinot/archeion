import { and, count, desc, eq, isNull, sql } from 'drizzle-orm';

import { folderLinkIdSchema, MS_PER_SECOND, type FolderLinkId, type NodeId, type UserId } from '@archeion/shared';

import type { FolderLink, FolderLinkRepository, NewFolderLink, SharedFolder } from '../../application/folderLinks/folderLinkRepository';
import type { LinkCreation, LinkRevocation } from '../../application/links/linkLifecycle';
import { isOpenFolder, ownedBy } from './access';
import type { Database } from './database';
import { isOpenLink } from './linkRows';
import { findOwnedFolder, nodeColumns } from './nodeRows';
import { toFolder, toNodeId, toUserId } from './rowMapping';
import { folderLinks, nodes } from './schema';

// A link works until it expires or is revoked.
export const isActiveFolderLink = isOpenLink(folderLinks);

type FolderLinkRow = {
	readonly id: string;
	readonly folderId: string;
	readonly createdAt: Date;
	readonly expiresAt: Date;
	readonly passwordHash: string | null;
	readonly accessCount: number;
	readonly lastAccessedAt: Date | null;
};

const linkColumns = {
	id: folderLinks.id,
	folderId: folderLinks.folderId,
	createdAt: folderLinks.createdAt,
	expiresAt: folderLinks.expiresAt,
	passwordHash: folderLinks.passwordHash,
	accessCount: folderLinks.accessCount,
	lastAccessedAt: folderLinks.lastAccessedAt,
};

export function createFolderLinkRepository(database: Database): FolderLinkRepository {
	return { create, listActive, revoke, findShared, recordAccess };

	async function create(link: NewFolderLink, maxActive: number): Promise<LinkCreation<FolderLink>> {
		const folder = await findOwnedFolder(database, link.ownerId, link.folderId);

		// The root is the whole drive, not a folder to hand out.
		if (folder === null || folder.parentId === null) {
			return { status: 'targetNotFound' };
		}

		const [active] = await database
			.select({ total: count() })
			.from(folderLinks)
			.where(and(eq(folderLinks.folderId, folder.id), isActiveFolderLink));

		if ((active?.total ?? 0) >= maxActive) {
			return { status: 'limitReached' };
		}

		const values = {
			ownerId: link.ownerId,
			folderId: folder.id,
			tokenHash: link.tokenHash,
			expiresAt: sql`now() + make_interval(secs => ${link.expiresInSeconds})`,
			passwordHash: link.passwordHash,
		};
		const [row] = await database.insert(folderLinks).values(values).returning(linkColumns);

		if (row === undefined) {
			throw new Error('Creating the folder link returned no row');
		}

		return { status: 'created', link: toFolderLink(row) };
	}

	async function listActive(ownerId: UserId, folderId: NodeId): Promise<ReadonlyArray<FolderLink>> {
		const rows = await database
			.select(linkColumns)
			.from(folderLinks)
			.where(and(eq(folderLinks.folderId, folderId), ownedBy(ownerId, folderLinks.ownerId), isActiveFolderLink))
			.orderBy(desc(folderLinks.createdAt));

		return rows.map(toFolderLink);
	}

	// One statement revokes, scoped to the owner; the read after it only tells "already" from "never".
	async function revoke(ownerId: UserId, linkId: FolderLinkId): Promise<LinkRevocation<null>> {
		const isOwnLink = and(eq(folderLinks.id, linkId), ownedBy(ownerId, folderLinks.ownerId));
		const revoked = await database
			.update(folderLinks)
			.set({ revokedAt: sql`now()` })
			.where(and(isOwnLink, isNull(folderLinks.revokedAt)))
			.returning({ id: folderLinks.id });

		if (revoked.length > 0) {
			return { status: 'revoked', revoked: null };
		}

		const [existing] = await database.select({ id: folderLinks.id }).from(folderLinks).where(isOwnLink);

		return existing === undefined ? { status: 'notFound' } : { status: 'alreadyRevoked' };
	}

	async function findShared(tokenHash: string): Promise<SharedFolder | null> {
		// The folder's own columns, and the link's under names of their own: both have an id.
		const columns = { ...nodeColumns, linkId: folderLinks.id, linkOwnerId: folderLinks.ownerId, passwordHash: folderLinks.passwordHash };
		const [row] = await database
			.select(columns)
			.from(folderLinks)
			.innerJoin(nodes, eq(nodes.id, folderLinks.folderId))
			.where(and(eq(folderLinks.tokenHash, tokenHash), isActiveFolderLink, isOpenFolder));

		if (row === undefined) {
			return null;
		}

		return {
			linkId: folderLinkIdSchema.parse(row.linkId),
			ownerId: toUserId(row.linkOwnerId),
			folder: toFolder(row),
			passwordHash: row.passwordHash,
		};
	}

	async function recordAccess(linkId: FolderLinkId, quietMs: number): Promise<boolean> {
		const isDue = sql`(${folderLinks.lastAccessedAt} is null or ${folderLinks.lastAccessedAt} < now() - make_interval(secs => ${quietMs / MS_PER_SECOND}))`;
		const counters = {
			accessCount: sql`${folderLinks.accessCount} + case when ${isDue} then 1 else 0 end`,
			lastAccessedAt: sql`case when ${isDue} then now() else ${folderLinks.lastAccessedAt} end`,
		};
		const updated = await database
			.update(folderLinks)
			.set(counters)
			.where(and(eq(folderLinks.id, linkId), isActiveFolderLink))
			.returning({ id: folderLinks.id });

		return updated.length > 0;
	}
}

function toFolderLink(row: FolderLinkRow): FolderLink {
	return {
		id: folderLinkIdSchema.parse(row.id),
		folderId: toNodeId(row.folderId),
		createdAt: row.createdAt,
		expiresAt: row.expiresAt,
		hasPassword: row.passwordHash !== null,
		accessCount: row.accessCount,
		lastAccessedAt: row.lastAccessedAt,
	};
}
