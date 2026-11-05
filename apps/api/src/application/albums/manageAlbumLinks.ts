import { MAX_ACTIVE_ALBUM_LINKS, type AlbumLinkId, type CollectionId, type UserId } from '@archeion/shared';

import { LinkLimitReachedError, NotFoundError } from '../../domain/errors';
import { assertUnreachable } from '../../lib/assertUnreachable';
import type { AuditLog } from '../auth/ports';
import type { PasswordHasher } from '../links/passwordHasher';
import { createLinkSecrets } from '../links/publicLink';
import type { AlbumLink, AlbumLinkRepository } from './albumLinkRepository';

export type ManageAlbumLinksDependencies = {
	readonly albumLinks: AlbumLinkRepository;
	readonly passwords: PasswordHasher;
	readonly auditLog: AuditLog;
};

export type CreateAlbumLinkInput = {
	readonly ownerId: UserId;
	readonly collectionId: CollectionId;
	readonly expiresInSeconds: number;
	readonly password: string | null;
	readonly requestId: string;
};

export type CreatedAlbumLink = {
	readonly link: AlbumLink;
	// Returned this once; only its hash is stored.
	readonly token: string;
};

export type AlbumLinksTarget = {
	readonly ownerId: UserId;
	readonly collectionId: CollectionId;
};

export type RevokeAlbumLinkInput = {
	readonly ownerId: UserId;
	readonly linkId: AlbumLinkId;
	readonly requestId: string;
};

export type ManageAlbumLinks = {
	readonly create: (input: CreateAlbumLinkInput) => Promise<CreatedAlbumLink>;
	readonly list: (input: AlbumLinksTarget) => Promise<ReadonlyArray<AlbumLink>>;
	// Revoking twice is a no-op, not an error.
	readonly revoke: (input: RevokeAlbumLinkInput) => Promise<void>;
};

/**
 * The links that share one of the owner's collections as an album: make one, list the working
 * ones, end one. Anything of someone else is a 404.
 */
export function buildManageAlbumLinks({ albumLinks, passwords, auditLog }: ManageAlbumLinksDependencies): ManageAlbumLinks {
	async function create(input: CreateAlbumLinkInput): Promise<CreatedAlbumLink> {
		const { token, tokenHash, passwordHash } = await createLinkSecrets(passwords, input.password);
		const newLink = {
			ownerId: input.ownerId,
			collectionId: input.collectionId,
			tokenHash,
			expiresInSeconds: input.expiresInSeconds,
			passwordHash,
		};
		const creation = await albumLinks.create(newLink, MAX_ACTIVE_ALBUM_LINKS);

		switch (creation.status) {
			case 'collectionNotFound':
				throw new NotFoundError('Collection not found');
			case 'limitReached':
				throw new LinkLimitReachedError('This collection has as many active links as it may');
			case 'created':
				await auditLog.record({ actorId: input.ownerId, action: 'album_link_created', requestId: input.requestId });

				return { link: creation.link, token };
			default:
				return assertUnreachable(creation);
		}
	}

	async function list(input: AlbumLinksTarget): Promise<ReadonlyArray<AlbumLink>> {
		const links = await albumLinks.listActive(input.ownerId, input.collectionId);

		if (links === null) {
			throw new NotFoundError('Collection not found');
		}

		return links;
	}

	async function revoke(input: RevokeAlbumLinkInput): Promise<void> {
		const outcome = await albumLinks.revoke(input.ownerId, input.linkId);

		if (outcome === 'notFound') {
			throw new NotFoundError('Album link not found');
		}

		if (outcome === 'alreadyRevoked') {
			return;
		}

		await auditLog.record({ actorId: input.ownerId, action: 'album_link_revoked', requestId: input.requestId });
	}

	return { create, list, revoke };
}
