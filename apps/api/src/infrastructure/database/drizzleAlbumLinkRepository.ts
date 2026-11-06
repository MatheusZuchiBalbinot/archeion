import { and, count, desc, eq, inArray, isNull, lt, sql } from 'drizzle-orm';

import {
	albumLinkIdSchema,
	collectionIdSchema,
	MS_PER_SECOND,
	userIdSchema,
	type AlbumLinkId,
	type CollectionId,
	type UserId,
} from '@archeion/shared';

import type { AlbumOpeningPurge } from '../../application/activity/purgeOldEvents';
import type { AlbumAccessOutcome, AlbumLink, AlbumLinkRepository, NewAlbumLink, SharedAlbum } from '../../application/albums/albumLinkRepository';
import type { LinkCreation, LinkRevocation } from '../../application/links/linkLifecycle';
import { ownedBy } from './access';
import type { Database } from './database';
import { isOpenLink } from './linkRows';
import { albumLinks, albumOpenings, collections } from './schema';

// A link works until it expires or is revoked.
export const isActiveAlbumLink = isOpenLink(albumLinks);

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

	function create(link: NewAlbumLink, maxActive: number): Promise<LinkCreation<AlbumLink>> {
		return database.transaction(async (transaction) => {
			const isOwnCollection = and(eq(collections.id, link.collectionId), ownedBy(link.ownerId, collections.ownerId));
			const [collection] = await transaction.select({ id: collections.id }).from(collections).where(isOwnCollection).for('update');

			if (collection === undefined) {
				return { status: 'targetNotFound' };
			}

			const [active] = await transaction
				.select({ total: count() })
				.from(albumLinks)
				.where(and(eq(albumLinks.collectionId, link.collectionId), isActiveAlbumLink));

			const isAtLimit = (active?.total ?? 0) >= maxActive;

			if (isAtLimit) {
				return { status: 'limitReached' };
			}

			const values = {
				collectionId: link.collectionId,
				ownerId: link.ownerId,
				tokenHash: link.tokenHash,
				expiresAt: sql`now() + make_interval(secs => ${link.expiresInSeconds})`,
				passwordHash: link.passwordHash,
			};
			const [row] = await transaction.insert(albumLinks).values(values).returning(linkColumns);

			if (row === undefined) {
				throw new Error('Inserting the album link returned no row');
			}

			return { status: 'created', link: toAlbumLink(row) };
		});
	}

	async function listActive(ownerId: UserId, collectionId: CollectionId): Promise<ReadonlyArray<AlbumLink> | null> {
		const [collection] = await database
			.select({ id: collections.id })
			.from(collections)
			.where(and(eq(collections.id, collectionId), ownedBy(ownerId, collections.ownerId)));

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

	// One statement revokes, scoped to the owner; the read after it only tells "already" from "never".
	async function revoke(ownerId: UserId, linkId: AlbumLinkId): Promise<LinkRevocation<null>> {
		const isOwnLink = and(eq(albumLinks.id, linkId), ownedBy(ownerId, albumLinks.ownerId));
		const revoked = await database
			.update(albumLinks)
			.set({ revokedAt: sql`now()` })
			.where(and(isOwnLink, isNull(albumLinks.revokedAt)))
			.returning({ id: albumLinks.id });

		if (revoked.length > 0) {
			return { status: 'revoked', revoked: null };
		}

		const [existing] = await database.select({ id: albumLinks.id }).from(albumLinks).where(isOwnLink);

		return existing === undefined ? { status: 'notFound' } : { status: 'alreadyRevoked' };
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
			ownerId: userIdSchema.parse(row.ownerId),
			passwordHash: row.passwordHash,
		};
	}

	function recordAccess(linkId: AlbumLinkId, quietMs: number): Promise<AlbumAccessOutcome> {
		const isDue = sql`(${albumLinks.lastAccessedAt} is null or ${albumLinks.lastAccessedAt} < now() - make_interval(secs => ${quietMs / MS_PER_SECOND}))`;
		const counters = {
			accessCount: sql`${albumLinks.accessCount} + case when ${isDue} then 1 else 0 end`,
			lastAccessedAt: sql`case when ${isDue} then now() else ${albumLinks.lastAccessedAt} end`,
		};

		return database.transaction(async (transaction) => {
			const [row] = await transaction
				.update(albumLinks)
				.set(counters)
				.where(and(eq(albumLinks.id, linkId), isActiveAlbumLink))
				// now() is the statement's own time, so only a counted opening carries it.
				.returning({ ownerId: albumLinks.ownerId, isCounted: sql<boolean>`${albumLinks.lastAccessedAt} = now()` });

			if (row === undefined) {
				return 'inactive';
			}

			if (!row.isCounted) {
				return 'quiet';
			}

			await transaction.insert(albumOpenings).values({ albumLinkId: linkId, ownerId: row.ownerId });

			return 'counted';
		});
	}
}

/**
 * Deletes the album openings from before the date, a batch at a time.
 */
export function createAlbumOpeningPurge(database: Database): AlbumOpeningPurge {
	return { deleteOlderThan };

	async function deleteOlderThan(before: Date, limit: number): Promise<number> {
		const batch = database.select({ id: albumOpenings.id }).from(albumOpenings).where(lt(albumOpenings.openedAt, before)).limit(limit);
		const deleted = await database.delete(albumOpenings).where(inArray(albumOpenings.id, batch)).returning({ id: albumOpenings.id });

		return deleted.length;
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
