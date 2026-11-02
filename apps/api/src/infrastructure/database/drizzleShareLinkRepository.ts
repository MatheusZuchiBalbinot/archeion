import { and, count, desc, eq, gt, isNull, lt, or, sql } from 'drizzle-orm';

import { shareLinkIdSchema, type NodeId, type ShareLinkId, type UserId } from '@archeion/shared';

import type {
	NewShareLink,
	RevokeOutcome,
	SharedLink,
	ShareLink,
	ShareLinkRepository,
	ShareLinkTransaction,
} from '../../application/shares/shareLinkRepository';
import type { StoredFile } from '../../domain/nodes/node';
import { isVisible, reachableBy } from './access';
import type { Executor } from './accountUsage';
import type { Database } from './database';
import { nodeColumns } from './drizzleNodeRepository';
import { toNodeId, toStoredFile } from './rowMapping';
import { nodes, shareLinks, users } from './schema';

type ShareLinkRow = {
	readonly id: string;
	readonly nodeId: string;
	readonly expiresAt: Date;
	readonly createdAt: Date;
	readonly passwordHash: string | null;
	readonly maxAccesses: number | null;
	readonly accessCount: number;
	readonly lastAccessedAt: Date | null;
};

const linkColumns = {
	id: shareLinks.id,
	nodeId: shareLinks.nodeId,
	expiresAt: shareLinks.expiresAt,
	createdAt: shareLinks.createdAt,
	passwordHash: shareLinks.passwordHash,
	maxAccesses: shareLinks.maxAccesses,
	accessCount: shareLinks.accessCount,
	lastAccessedAt: shareLinks.lastAccessedAt,
};

/**
 * A link that still works: not revoked, not expired, and with an access left when it is limited.
 * The one definition, for the links of a file, the public route and the Shared view alike.
 */
export const isActiveShareLink = and(
	isNull(shareLinks.revokedAt),
	gt(shareLinks.expiresAt, sql`now()`),
	or(isNull(shareLinks.maxAccesses), lt(shareLinks.accessCount, shareLinks.maxAccesses)),
);

export function createShareLinkRepository(database: Database): ShareLinkRepository {
	return { runExclusive, listActive, revoke, findSharedLink, recordAccess };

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
			.where(and(eq(shareLinks.nodeId, fileId), reachableBy(ownerId), isActiveShareLink))
			.orderBy(desc(shareLinks.createdAt));

		return rows.map(toShareLink);
	}

	async function revoke(ownerId: UserId, linkId: ShareLinkId): Promise<RevokeOutcome> {
		const [link] = await database
			.select({ fileId: shareLinks.nodeId })
			.from(shareLinks)
			.innerJoin(nodes, eq(nodes.id, shareLinks.nodeId))
			.where(and(eq(shareLinks.id, linkId), reachableBy(ownerId)));

		if (link === undefined) {
			return { status: 'notFound' };
		}

		const revoked = await database
			.update(shareLinks)
			.set({ revokedAt: sql`now()` })
			.where(and(eq(shareLinks.id, linkId), isNull(shareLinks.revokedAt)))
			.returning({ id: shareLinks.id });

		return revoked.length > 0 ? { status: 'revoked', fileId: toNodeId(link.fileId) } : { status: 'alreadyRevoked' };
	}

	async function findSharedLink(tokenHash: string): Promise<SharedLink | null> {
		const isSharedReadyFile = and(eq(shareLinks.tokenHash, tokenHash), isActiveShareLink, eq(nodes.kind, 'file'), isVisible);
		const columns = { ...nodeColumns, linkId: shareLinks.id, passwordHash: shareLinks.passwordHash };
		const [row] = await database.select(columns).from(shareLinks).innerJoin(nodes, eq(nodes.id, shareLinks.nodeId)).where(isSharedReadyFile);

		if (row === undefined) {
			return null;
		}

		return { id: shareLinkIdSchema.parse(row.linkId), file: toStoredFile(row), passwordHash: row.passwordHash };
	}

	async function recordAccess(linkId: ShareLinkId): Promise<boolean> {
		const counted = await database
			.update(shareLinks)
			.set({ accessCount: sql`${shareLinks.accessCount} + 1`, lastAccessedAt: sql`now()` })
			.where(and(eq(shareLinks.id, linkId), isActiveShareLink))
			.returning({ id: shareLinks.id });

		return counted.length > 0;
	}
}

function bindTransaction(executor: Executor, ownerId: UserId): ShareLinkTransaction {
	return { findOwnedFile, countActive, create };

	async function findOwnedFile(fileId: NodeId): Promise<StoredFile | null> {
		const isOwnReadyFile = and(eq(nodes.id, fileId), reachableBy(ownerId), eq(nodes.kind, 'file'), isVisible);
		const [row] = await executor.select(nodeColumns).from(nodes).where(isOwnReadyFile);

		return row === undefined ? null : toStoredFile(row);
	}

	async function countActive(fileId: NodeId): Promise<number> {
		const [row] = await executor
			.select({ total: count() })
			.from(shareLinks)
			.where(and(eq(shareLinks.nodeId, fileId), isActiveShareLink));

		return row?.total ?? 0;
	}

	async function create(link: NewShareLink): Promise<ShareLink> {
		const values = {
			nodeId: link.fileId,
			createdBy: link.createdBy,
			tokenHash: link.tokenHash,
			expiresAt: sql`now() + make_interval(secs => ${link.expiresInSeconds})`,
			passwordHash: link.passwordHash,
			maxAccesses: link.maxAccesses,
		};
		const [row] = await executor.insert(shareLinks).values(values).returning(linkColumns);

		if (row === undefined) {
			throw new Error('Inserting the share link returned no row');
		}

		return toShareLink(row);
	}
}

function toShareLink(row: ShareLinkRow): ShareLink {
	return {
		id: shareLinkIdSchema.parse(row.id),
		fileId: toNodeId(row.nodeId),
		expiresAt: row.expiresAt,
		createdAt: row.createdAt,
		hasPassword: row.passwordHash !== null,
		maxAccesses: row.maxAccesses,
		accessCount: row.accessCount,
		lastAccessedAt: row.lastAccessedAt,
	};
}
