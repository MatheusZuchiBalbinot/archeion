import { and, count, desc, eq, isNull, lt, sql } from 'drizzle-orm';

import { uploadLinkIdSchema, type NodeId, type UploadLinkId, type UserId } from '@archeion/shared';

import type { LinkCreation, LinkRevocation } from '../../application/links/linkLifecycle';
import type {
	NewUploadLink,
	OpenUploadLink,
	UploadLink,
	UploadLinkRepository,
} from '../../application/uploadLinks/uploadLinkRepository';
import { isOpenFolder, ownedBy } from './access';
import type { Database } from './database';
import { isOpenLink } from './linkRows';
import { findOwnedFolder, nodeColumns } from './nodeRows';
import { firstRow, toFolder, toNodeId, toUserId } from './rowMapping';
import { nodes, uploadLinks } from './schema';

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
const isOpenUploadLink = isOpenLink(uploadLinks);
const hasFilesLeft = lt(uploadLinks.filesReceived, uploadLinks.maxFiles);

export function createUploadLinkRepository(database: Database): UploadLinkRepository {
	return { create, listActive, revoke, findOpen, takeFileSlot, giveFileSlotBack };

	async function create(link: NewUploadLink, maxActive: number): Promise<LinkCreation<UploadLink>> {
		const folder = await findOwnedFolder(database, link.ownerId, link.folderId);

		if (folder === null) {
			return { status: 'targetNotFound' };
		}

		const active = firstRow(
			await database
				.select({ total: count() })
				.from(uploadLinks)
				.where(and(eq(uploadLinks.folderId, folder.id), isOpenUploadLink, hasFilesLeft)),
			'Counting the open upload links',
		);

		if (active.total >= maxActive) {
			return { status: 'limitReached' };
		}

		const values = {
			ownerId: link.ownerId,
			folderId: folder.id,
			tokenHash: link.tokenHash,
			expiresAt: sql`now() + make_interval(secs => ${link.expiresInSeconds})`,
			passwordHash: link.passwordHash,
			maxFiles: link.maxFiles,
		};
		const row = firstRow(
			await database.insert(uploadLinks).values(values).returning(linkColumns),
			'Creating the upload link',
		);

		return { status: 'created', link: toUploadLink(row) };
	}

	async function listActive(ownerId: UserId, folderId: NodeId): Promise<ReadonlyArray<UploadLink>> {
		const rows = await database
			.select(linkColumns)
			.from(uploadLinks)
			.where(
				and(eq(uploadLinks.folderId, folderId), ownedBy(ownerId, uploadLinks.ownerId), isOpenUploadLink, hasFilesLeft),
			)
			.orderBy(desc(uploadLinks.createdAt));

		return rows.map(toUploadLink);
	}

	// One statement revokes, scoped to the owner; the read after it only tells "already" from "never".
	async function revoke(ownerId: UserId, linkId: UploadLinkId): Promise<LinkRevocation<null>> {
		const isOwnLink = and(eq(uploadLinks.id, linkId), ownedBy(ownerId, uploadLinks.ownerId));
		const revoked = await database
			.update(uploadLinks)
			.set({ revokedAt: sql`now()` })
			.where(and(isOwnLink, isNull(uploadLinks.revokedAt)))
			.returning({ id: uploadLinks.id });

		if (revoked.length > 0) {
			return { status: 'revoked', revoked: null };
		}

		const [existing] = await database.select({ id: uploadLinks.id }).from(uploadLinks).where(isOwnLink);

		return existing === undefined ? { status: 'notFound' } : { status: 'alreadyRevoked' };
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
			.where(and(eq(uploadLinks.tokenHash, tokenHash), isOpenUploadLink, isOpenFolder));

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
