import { and, count, desc, eq, gt, isNull, sql } from 'drizzle-orm';

import { shareLinkIdSchema, type NodeId, type ShareLinkId, type UserId } from '@archeion/shared';

import type { NewShareLink, RevokeOutcome, ShareLink, ShareLinkRepository, ShareLinkTransaction } from '../../application/shares/shareLinkRepository';
import type { StoredFile } from '../../domain/nodes/node';
import type { Executor } from './accountUsage';
import type { Database } from './database';
import { isVisible, nodeColumns } from './drizzleNodeRepository';
import { toNodeId, toStoredFile } from './rowMapping';
import { nodes, shareLinks, users } from './schema';

type ShareLinkRow = {
	readonly id: string;
	readonly nodeId: string;
	readonly expiresAt: Date;
	readonly createdAt: Date;
};

const linkColumns = { id: shareLinks.id, nodeId: shareLinks.nodeId, expiresAt: shareLinks.expiresAt, createdAt: shareLinks.createdAt };
const isActive = and(isNull(shareLinks.revokedAt), gt(shareLinks.expiresAt, sql`now()`));

export function createShareLinkRepository(database: Database): ShareLinkRepository {
	return { runExclusive, listActive, revoke, findSharedFile };

	function runExclusive<T>(ownerId: UserId, work: (transaction: ShareLinkTransaction) => Promise<T>): Promise<T> {
		return database.transaction(async (transaction) => {
			await transaction.select({ id: users.id }).from(users).where(eq(users.id, ownerId)).for('update');

			return work(bindTransaction(transaction, ownerId));
		});
	}

	async function listActive(ownerId: UserId, fileId: NodeId): Promise<ReadonlyArray<ShareLink>> {
		const rows = await database
			.select(linkColumns)
			.from(shareLinks)
			.innerJoin(nodes, eq(nodes.id, shareLinks.nodeId))
			.where(and(eq(shareLinks.nodeId, fileId), eq(nodes.ownerId, ownerId), isActive))
			.orderBy(desc(shareLinks.createdAt));

		return rows.map(toShareLink);
	}

	async function revoke(ownerId: UserId, linkId: ShareLinkId): Promise<RevokeOutcome> {
		const [link] = await database
			.select({ revokedAt: shareLinks.revokedAt })
			.from(shareLinks)
			.innerJoin(nodes, eq(nodes.id, shareLinks.nodeId))
			.where(and(eq(shareLinks.id, linkId), eq(nodes.ownerId, ownerId)));

		if (link === undefined) {
			return 'notFound';
		}

		const revoked = await database
			.update(shareLinks)
			.set({ revokedAt: sql`now()` })
			.where(and(eq(shareLinks.id, linkId), isNull(shareLinks.revokedAt)))
			.returning({ id: shareLinks.id });

		return revoked.length > 0 ? 'revoked' : 'alreadyRevoked';
	}

	async function findSharedFile(tokenHash: string): Promise<StoredFile | null> {
		const isSharedReadyFile = and(eq(shareLinks.tokenHash, tokenHash), isActive, eq(nodes.kind, 'file'), isVisible);
		const [row] = await database.select(nodeColumns).from(shareLinks).innerJoin(nodes, eq(nodes.id, shareLinks.nodeId)).where(isSharedReadyFile);

		return row === undefined ? null : toStoredFile(row);
	}
}

function bindTransaction(executor: Executor, ownerId: UserId): ShareLinkTransaction {
	return { findOwnedFile, countActive, create };

	async function findOwnedFile(fileId: NodeId): Promise<StoredFile | null> {
		const isOwnReadyFile = and(eq(nodes.id, fileId), eq(nodes.ownerId, ownerId), eq(nodes.kind, 'file'), isVisible);
		const [row] = await executor.select(nodeColumns).from(nodes).where(isOwnReadyFile);

		return row === undefined ? null : toStoredFile(row);
	}

	async function countActive(fileId: NodeId): Promise<number> {
		const [row] = await executor
			.select({ total: count() })
			.from(shareLinks)
			.where(and(eq(shareLinks.nodeId, fileId), isActive));

		return row?.total ?? 0;
	}

	async function create(link: NewShareLink): Promise<ShareLink> {
		const values = {
			nodeId: link.fileId,
			createdBy: link.createdBy,
			tokenHash: link.tokenHash,
			expiresAt: sql`now() + make_interval(secs => ${link.expiresInSeconds})`,
		};
		const [row] = await executor.insert(shareLinks).values(values).returning(linkColumns);

		if (row === undefined) {
			throw new Error('Inserting the share link returned no row');
		}

		return toShareLink(row);
	}
}

function toShareLink(row: ShareLinkRow): ShareLink {
	return { id: shareLinkIdSchema.parse(row.id), fileId: toNodeId(row.nodeId), expiresAt: row.expiresAt, createdAt: row.createdAt };
}
