import { and, desc, eq, gt, isNull, lt, sql } from 'drizzle-orm';

import { uploadLinkIdSchema, type NodeId, type UploadLinkId, type UserId } from '@archeion/shared';

import type {
	NewUploadLink,
	OpenUploadLink,
	RevokeUploadLinkOutcome,
	UploadLink,
	UploadLinkRepository,
	UploadLinkTransaction,
} from '../../application/uploadLinks/uploadLinkRepository';
import type { Folder } from '../../domain/nodes/node';
import { reachableBy } from './access';
import type { Executor } from './accountUsage';
import type { Database } from './database';
import { nodeColumns } from './drizzleNodeRepository';
import { toFolder, toNodeId, toUserId } from './rowMapping';
import { nodes, uploadLinks, users } from './schema';

type UploadLinkRow = {
	readonly id: string;
	readonly folderId: string;
	readonly createdAt: Date;
	readonly expiresAt: Date;
	readonly passwordHash: string | null;
	readonly maxFiles: number;
	readonly filesReceived: number;
};

const linkColumns = {
	id: uploadLinks.id,
	folderId: uploadLinks.folderId,
	createdAt: uploadLinks.createdAt,
	expiresAt: uploadLinks.expiresAt,
	passwordHash: uploadLinks.passwordHash,
	maxFiles: uploadLinks.maxFiles,
	filesReceived: uploadLinks.filesReceived,
};

// Not revoked and not expired; whether files are left is checked on its own.
const isOpenUploadLink = and(isNull(uploadLinks.revokedAt), gt(uploadLinks.expiresAt, sql`now()`));
const hasFilesLeft = lt(uploadLinks.filesReceived, uploadLinks.maxFiles);
// The folder a link sends to, outside the trash.
const isVisibleFolder = and(eq(nodes.kind, 'folder'), isNull(nodes.deletedAt));

export function createUploadLinkRepository(database: Database): UploadLinkRepository {
	return { runExclusive, listActive, revoke, findOpen, takeFileSlot, giveFileSlotBack };

	function runExclusive<T>(ownerId: UserId, work: (transaction: UploadLinkTransaction) => Promise<T>): Promise<T> {
		return database.transaction(async (transaction) => {
			await transaction.select({ id: users.id }).from(users).where(eq(users.id, ownerId)).for('update');

			return work(bindTransaction(transaction, ownerId));
		});
	}

	async function listActive(ownerId: UserId, folderId: NodeId): Promise<ReadonlyArray<UploadLink>> {
		const rows = await database
			.select(linkColumns)
			.from(uploadLinks)
			.where(and(eq(uploadLinks.folderId, folderId), eq(uploadLinks.ownerId, ownerId), isOpenUploadLink, hasFilesLeft))
			.orderBy(desc(uploadLinks.createdAt));

		return rows.map(toUploadLink);
	}

	async function revoke(ownerId: UserId, linkId: UploadLinkId): Promise<RevokeUploadLinkOutcome> {
		const [link] = await database
			.select({ revokedAt: uploadLinks.revokedAt })
			.from(uploadLinks)
			.where(and(eq(uploadLinks.id, linkId), eq(uploadLinks.ownerId, ownerId)));

		if (link === undefined) {
			return 'notFound';
		}

		const revoked = await database
			.update(uploadLinks)
			.set({ revokedAt: sql`now()` })
			.where(and(eq(uploadLinks.id, linkId), isNull(uploadLinks.revokedAt)))
			.returning({ id: uploadLinks.id });

		return revoked.length > 0 ? 'revoked' : 'alreadyRevoked';
	}

	async function findOpen(tokenHash: string): Promise<OpenUploadLink | null> {
		// The folder's own columns, and the link's under names of their own: both have an id.
		const columns = {
			...nodeColumns,
			linkId: uploadLinks.id,
			linkOwnerId: uploadLinks.ownerId,
			linkExpiresAt: uploadLinks.expiresAt,
			passwordHash: uploadLinks.passwordHash,
			maxFiles: uploadLinks.maxFiles,
			filesReceived: uploadLinks.filesReceived,
		};
		const [row] = await database
			.select(columns)
			.from(uploadLinks)
			.innerJoin(nodes, eq(nodes.id, uploadLinks.folderId))
			.where(and(eq(uploadLinks.tokenHash, tokenHash), isOpenUploadLink, isVisibleFolder));

		if (row === undefined) {
			return null;
		}

		return {
			id: uploadLinkIdSchema.parse(row.linkId),
			ownerId: toUserId(row.linkOwnerId),
			folder: toFolder(row),
			passwordHash: row.passwordHash,
			filesLeft: row.maxFiles - row.filesReceived,
			expiresAt: row.linkExpiresAt,
		};
	}

	async function takeFileSlot(linkId: UploadLinkId): Promise<boolean> {
		const taken = await database
			.update(uploadLinks)
			.set({ filesReceived: sql`${uploadLinks.filesReceived} + 1` })
			.where(and(eq(uploadLinks.id, linkId), isOpenUploadLink, hasFilesLeft))
			.returning({ id: uploadLinks.id });

		return taken.length > 0;
	}

	async function giveFileSlotBack(linkId: UploadLinkId): Promise<void> {
		await database
			.update(uploadLinks)
			.set({ filesReceived: sql`greatest(${uploadLinks.filesReceived} - 1, 0)` })
			.where(eq(uploadLinks.id, linkId));
	}
}

function bindTransaction(executor: Executor, ownerId: UserId): UploadLinkTransaction {
	return { findOwnedFolder, countActive, create };

	async function findOwnedFolder(folderId: NodeId): Promise<Folder | null> {
		const [row] = await executor
			.select(nodeColumns)
			.from(nodes)
			.where(and(eq(nodes.id, folderId), reachableBy(ownerId), isVisibleFolder));

		return row === undefined ? null : toFolder(row);
	}

	async function countActive(folderId: NodeId): Promise<number> {
		const rows = await executor
			.select({ id: uploadLinks.id })
			.from(uploadLinks)
			.where(and(eq(uploadLinks.folderId, folderId), isOpenUploadLink, hasFilesLeft));

		return rows.length;
	}

	async function create(link: NewUploadLink): Promise<UploadLink> {
		const values = {
			ownerId: link.ownerId,
			folderId: link.folderId,
			tokenHash: link.tokenHash,
			expiresAt: sql`now() + make_interval(secs => ${link.expiresInSeconds})`,
			passwordHash: link.passwordHash,
			maxFiles: link.maxFiles,
		};
		const [row] = await executor.insert(uploadLinks).values(values).returning(linkColumns);

		if (row === undefined) {
			throw new Error('Creating the upload link returned no row');
		}

		return toUploadLink(row);
	}
}

function toUploadLink(row: UploadLinkRow): UploadLink {
	return {
		id: uploadLinkIdSchema.parse(row.id),
		folderId: toNodeId(row.folderId),
		createdAt: row.createdAt,
		expiresAt: row.expiresAt,
		hasPassword: row.passwordHash !== null,
		maxFiles: row.maxFiles,
		filesReceived: row.filesReceived,
	};
}
