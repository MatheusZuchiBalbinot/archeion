import { and, count, desc, eq, isNull, lt, or, sql, type SQL } from 'drizzle-orm';

import {
	MS_PER_SECOND,
	NODE_KIND,
	shareLinkIdSchema,
	type NodeId,
	type ShareLinkId,
	type UserId,
} from '@archeion/shared';

import type { LinkCreation, LinkRevocation } from '../../application/links/linkLifecycle';
import type {
	NewShareLink,
	RecentVisit,
	SharedLink,
	ShareLink,
	ShareLinkRepository,
} from '../../application/shares/shareLinkRepository';
import { isVisible, ownedBy, reachableBy } from './access';
import type { Database, Executor } from './database';
import { isOpenLink } from './linkRows';
import { findOwnedFile, nodeColumns } from './nodeRows';
import { firstRow, toNodeId, toStoredFile } from './rowMapping';
import { nodes, shareLinks, shareLinkVisits } from './schema';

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
	isOpenLink(shareLinks),
	or(isNull(shareLinks.maxAccesses), lt(shareLinks.accessCount, shareLinks.maxAccesses)),
);

// Thrown inside the transaction only to undo the visit's row; never leaves this file.
class NoAccessLeft extends Error {}

export function createShareLinkRepository(database: Database): ShareLinkRepository {
	return { create, listActive, revoke, extend, findSharedLink, recordAccess };

	async function create(link: NewShareLink, maxActive: number): Promise<LinkCreation<ShareLink>> {
		const file = await findOwnedFile(database, link.ownerId, link.fileId);

		if (file === null) {
			return { status: 'targetNotFound' };
		}

		const active = firstRow(
			await database
				.select({ total: count() })
				.from(shareLinks)
				.where(and(eq(shareLinks.nodeId, file.id), isActiveShareLink)),
			'Counting the active share links',
		);

		if (active.total >= maxActive) {
			return { status: 'limitReached' };
		}

		const values = {
			nodeId: file.id,
			ownerId: link.ownerId,
			tokenHash: link.tokenHash,
			expiresAt: sql`now() + make_interval(secs => ${link.expiresInSeconds})`,
			passwordHash: link.passwordHash,
			maxAccesses: link.maxAccesses,
		};
		const row = firstRow(
			await database.insert(shareLinks).values(values).returning(linkColumns),
			'Inserting the share link',
		);

		return { status: 'created', link: toShareLink(row) };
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

	// One statement revokes, scoped to the owner; the read after it only tells "already" from "never".
	async function revoke(ownerId: UserId, linkId: ShareLinkId): Promise<LinkRevocation<{ readonly fileId: NodeId }>> {
		const isOwnLink = and(eq(shareLinks.id, linkId), ownedBy(ownerId, shareLinks.ownerId));
		const [revoked] = await database
			.update(shareLinks)
			.set({ revokedAt: sql`now()` })
			.where(and(isOwnLink, isNull(shareLinks.revokedAt)))
			.returning({ fileId: shareLinks.nodeId });

		if (revoked !== undefined) {
			return { status: 'revoked', revoked: { fileId: toNodeId(revoked.fileId) } };
		}

		const [existing] = await database.select({ id: shareLinks.id }).from(shareLinks).where(isOwnLink);

		return existing === undefined ? { status: 'notFound' } : { status: 'alreadyRevoked' };
	}

	// The end is counted by the database from now, as when the link was made.
	async function extend(ownerId: UserId, linkId: ShareLinkId, expiresInSeconds: number): Promise<ShareLink | null> {
		const [extended] = await database
			.update(shareLinks)
			.set({ expiresAt: sql`now() + make_interval(secs => ${expiresInSeconds})` })
			.where(and(eq(shareLinks.id, linkId), ownedBy(ownerId, shareLinks.ownerId), isActiveShareLink))
			.returning();

		return extended === undefined ? null : toShareLink(extended);
	}

	async function findSharedLink(tokenHash: string, visit: RecentVisit | null): Promise<SharedLink | null> {
		const isWorking =
			visit === null ? isActiveShareLink : or(isActiveShareLink, and(isOpenLink(shareLinks), hasRecentVisit(visit)));
		const isSharedReadyFile = and(
			eq(shareLinks.tokenHash, tokenHash),
			isWorking,
			eq(nodes.kind, NODE_KIND.file),
			isVisible,
		);
		const columns = { ...nodeColumns, linkId: shareLinks.id, passwordHash: shareLinks.passwordHash };
		const [row] = await database
			.select(columns)
			.from(shareLinks)
			.innerJoin(nodes, eq(nodes.id, shareLinks.nodeId))
			.where(isSharedReadyFile);

		if (row === undefined) {
			return null;
		}

		return { id: shareLinkIdSchema.parse(row.linkId), file: toStoredFile(row), passwordHash: row.passwordHash };
	}

	// The visit's row is the turn: taking it (new, or past the while) locks it, so a second request of
	// the same browser waits and then finds it recent. An access the link has no more of undoes it.
	async function recordAccess(linkId: ShareLinkId, visit: RecentVisit): Promise<boolean> {
		try {
			return await database.transaction(async (transaction) => {
				const isNewVisit = await takeVisit(transaction, linkId, visit);

				if (!isNewVisit) {
					return isLinkOpen(transaction, linkId);
				}

				const counted = await transaction
					.update(shareLinks)
					.set({ accessCount: sql`${shareLinks.accessCount} + 1`, lastAccessedAt: sql`now()` })
					.where(and(eq(shareLinks.id, linkId), isActiveShareLink))
					.returning({ id: shareLinks.id });

				if (counted.length === 0) {
					throw new NoAccessLeft();
				}

				await transaction
					.delete(shareLinkVisits)
					.where(and(eq(shareLinkVisits.shareLinkId, linkId), isPastTheWhile(visit)));

				return true;
			});
		} catch (error) {
			if (error instanceof NoAccessLeft) {
				return false;
			}

			throw error;
		}
	}
}

function isPastTheWhile(visit: RecentVisit): SQL {
	return sql`${shareLinkVisits.countedAt} <= now() - make_interval(secs => ${visit.quietMs / MS_PER_SECOND})`;
}

function hasRecentVisit(visit: RecentVisit): SQL {
	return sql`exists (select 1 from ${shareLinkVisits} where ${shareLinkVisits.shareLinkId} = ${shareLinks.id} and ${shareLinkVisits.visitHash} = ${visit.visitHash} and not ${isPastTheWhile(visit)})`;
}

// True when the row is new or was past the while: this visit takes an access.
async function takeVisit(executor: Executor, linkId: ShareLinkId, visit: RecentVisit): Promise<boolean> {
	const taken = await executor
		.insert(shareLinkVisits)
		.values({ shareLinkId: linkId, visitHash: visit.visitHash })
		.onConflictDoUpdate({
			target: [shareLinkVisits.shareLinkId, shareLinkVisits.visitHash],
			set: { countedAt: sql`now()` },
			setWhere: isPastTheWhile(visit),
		})
		.returning({ shareLinkId: shareLinkVisits.shareLinkId });

	return taken.length > 0;
}

// A browser within its while opens the link even after the access it took was the last one.
async function isLinkOpen(executor: Executor, linkId: ShareLinkId): Promise<boolean> {
	const [open] = await executor
		.select({ id: shareLinks.id })
		.from(shareLinks)
		.where(and(eq(shareLinks.id, linkId), isOpenLink(shareLinks)));

	return open !== undefined;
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
