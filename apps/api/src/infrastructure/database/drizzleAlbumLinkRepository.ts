import { and, count, desc, eq, gt, isNull, sql } from 'drizzle-orm';

import { albumLinkIdSchema, collectionIdSchema, userIdSchema, type AlbumLinkId, type CollectionId, type UserId } from '@archeion/shared';

import type {
	AlbumAccessOutcome,
	AlbumLink,
	AlbumLinkRepository,
	AlbumLinkRevokeOutcome,
	NewAlbumLink,
	SharedAlbum,
} from '../../application/albums/albumLinkRepository';
import { ShareLinkLimitReachedError } from '../../domain/errors';
import type { Database } from './database';
import { albumLinks, collections } from './schema';

const MS_PER_SECOND = 1000;

// A link works until it expires or is revoked.
export const isActiveAlbumLink = and(isNull(albumLinks.revokedAt), gt(albumLinks.expiresAt, sql`now()`));

const linkColumns = {
	id: albumLinks.id,
	expiresAt: albumLinks.expiresAt,
	createdAt: albumLinks.createdAt,
	passwordHash: albumLinks.passwordHash,
	accessCount: albumLinks.accessCount,
	lastAccessedAt: albumLinks.lastAccessedAt,
};

const sharedColumns = {
	linkId: albumLinks.id,
	collectionId: collections.id,
	name: collections.name,
	description: collections.description,
	coverNodeId: collections.coverNodeId,
	ownerId: collections.ownerId,
	passwordHash: albumLinks.passwordHash,
};

type AlbumLinkRow = {
	readonly id: string;
	readonly expiresAt: Date;
	readonly createdAt: Date;
	readonly passwordHash: string | null;
	readonly accessCount: number;
	readonly lastAccessedAt: Date | null;
};

export function createAlbumLinkRepository(database: Database): AlbumLinkRepository {
	return { create, listActive, revoke, findShared, recordAccess };

	function create(link: NewAlbumLink, maxActive: number): Promise<AlbumLink | null> {
		return database.transaction(async (transaction) => {
			const isOwnCollection = and(eq(collections.id, link.collectionId), eq(collections.ownerId, link.ownerId));
			const [collection] = await transaction.select({ id: collections.id }).from(collections).where(isOwnCollection).for('update');

			if (collection === undefined) {
				return null;
			}

			const [active] = await transaction
				.select({ total: count() })
				.from(albumLinks)
				.where(and(eq(albumLinks.collectionId, link.collectionId), isActiveAlbumLink));

			if ((active?.total ?? 0) >= maxActive) {
				throw new ShareLinkLimitReachedError('This collection has as many active links as it may');
			}

			const values = {
				collectionId: link.collectionId,
				createdBy: link.ownerId,
				tokenHash: link.tokenHash,
				expiresAt: sql`now() + make_interval(secs => ${link.expiresInSeconds})`,
				passwordHash: link.passwordHash,
			};
			const [row] = await transaction.insert(albumLinks).values(values).returning(linkColumns);

			if (row === undefined) {
				throw new Error('Inserting the album link returned no row');
			}

			return toAlbumLink(row);
		});
	}

	async function listActive(ownerId: UserId, collectionId: CollectionId): Promise<ReadonlyArray<AlbumLink> | null> {
		const [collection] = await database
			.select({ id: collections.id })
			.from(collections)
			.where(and(eq(collections.id, collectionId), eq(collections.ownerId, ownerId)));

		if (collection === undefined) {
			return null;
		}

		const rows = await database
			.select(linkColumns)
			.from(albumLinks)
			.where(and(eq(albumLinks.collectionId, collectionId), isActiveAlbumLink))
			.orderBy(desc(albumLinks.createdAt));

		return rows.map(toAlbumLink);
	}

	async function revoke(ownerId: UserId, linkId: AlbumLinkId): Promise<AlbumLinkRevokeOutcome> {
		const [link] = await database
			.select({ id: albumLinks.id })
			.from(albumLinks)
			.innerJoin(collections, eq(collections.id, albumLinks.collectionId))
			.where(and(eq(albumLinks.id, linkId), eq(collections.ownerId, ownerId)));

		if (link === undefined) {
			return 'notFound';
		}

		const revoked = await database
			.update(albumLinks)
			.set({ revokedAt: sql`now()` })
			.where(and(eq(albumLinks.id, linkId), isNull(albumLinks.revokedAt)))
			.returning({ id: albumLinks.id });

		return revoked.length > 0 ? 'revoked' : 'alreadyRevoked';
	}

	async function findShared(tokenHash: string): Promise<SharedAlbum | null> {
		const [row] = await database
			.select(sharedColumns)
			.from(albumLinks)
			.innerJoin(collections, eq(collections.id, albumLinks.collectionId))
			.where(and(eq(albumLinks.tokenHash, tokenHash), isActiveAlbumLink));

		if (row === undefined) {
			return null;
		}

		return {
			linkId: albumLinkIdSchema.parse(row.linkId),
			collectionId: collectionIdSchema.parse(row.collectionId),
			name: row.name,
			description: row.description,
			coverNodeId: row.coverNodeId,
			ownerId: userIdSchema.parse(row.ownerId),
			passwordHash: row.passwordHash,
		};
	}

	async function recordAccess(linkId: AlbumLinkId, quietMs: number): Promise<AlbumAccessOutcome> {
		const isDue = sql`(${albumLinks.lastAccessedAt} is null or ${albumLinks.lastAccessedAt} < now() - make_interval(secs => ${quietMs / MS_PER_SECOND}))`;
		const [row] = await database
			.update(albumLinks)
			.set({
				accessCount: sql`${albumLinks.accessCount} + case when ${isDue} then 1 else 0 end`,
				lastAccessedAt: sql`case when ${isDue} then now() else ${albumLinks.lastAccessedAt} end`,
			})
			.where(and(eq(albumLinks.id, linkId), isActiveAlbumLink))
			// now() is the statement's own time, so only a counted opening carries it.
			.returning({ isCounted: sql<boolean>`${albumLinks.lastAccessedAt} = now()` });

		if (row === undefined) {
			return 'inactive';
		}

		return row.isCounted ? 'counted' : 'quiet';
	}
}

function toAlbumLink(row: AlbumLinkRow): AlbumLink {
	return {
		id: albumLinkIdSchema.parse(row.id),
		expiresAt: row.expiresAt,
		createdAt: row.createdAt,
		hasPassword: row.passwordHash !== null,
		accessCount: row.accessCount,
		lastAccessedAt: row.lastAccessedAt,
	};
}
