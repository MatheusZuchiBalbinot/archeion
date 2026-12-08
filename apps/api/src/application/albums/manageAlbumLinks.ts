import { MAX_ACTIVE_ALBUM_LINKS, type AlbumLinkId, type CollectionId, type UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import { createLinkWithTrail, revokeLinkWithTrail, type CreateLinkFlow, type RevokeLinkFlow } from '../links/linkLifecycle';
import { createLinkSecrets } from '../links/publicLink';
import type { PasswordHasher } from '../shared/passwordHasher';
import type { Transact } from '../shared/transact';
import type { AlbumLink, AlbumLinkRepository, AlbumLinksWithTrail, NewAlbumLink } from './albumLinkRepository';

export type ManageAlbumLinksDependencies = {
	readonly albumLinks: AlbumLinkRepository;
	readonly transact: Transact<AlbumLinksWithTrail>;
	readonly passwords: PasswordHasher;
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
export function buildManageAlbumLinks({ albumLinks, transact, passwords }: ManageAlbumLinksDependencies): ManageAlbumLinks {
	async function create(input: CreateAlbumLinkInput): Promise<CreatedAlbumLink> {
		const { token, tokenHash, passwordHash } = await createLinkSecrets(passwords, input.password);
		const newLink: NewAlbumLink = {
			ownerId: input.ownerId,
			collectionId: input.collectionId,
			tokenHash,
			expiresInSeconds: input.expiresInSeconds,
			passwordHash,
		};
		const flow: CreateLinkFlow<AlbumLinksWithTrail, AlbumLink> = {
			transact,
			ownerId: input.ownerId,
			requestId: input.requestId,
			createdAction: 'album_link_created',
			create: (ports) => ports.albumLinks.create(newLink, MAX_ACTIVE_ALBUM_LINKS),
		};

		return { link: await createLinkWithTrail(flow), token };
	}

	async function list(input: AlbumLinksTarget): Promise<ReadonlyArray<AlbumLink>> {
		const links = await albumLinks.listActive(input.ownerId, input.collectionId);

		if (links === null) {
			throw new NotFoundError('Collection not found');
		}

		return links;
	}

	async function revoke(input: RevokeAlbumLinkInput): Promise<void> {
		const flow: RevokeLinkFlow<AlbumLinksWithTrail, null> = {
			transact,
			ownerId: input.ownerId,
			requestId: input.requestId,
			revokedAction: 'album_link_revoked',
			revoke: (ports) => ports.albumLinks.revoke(input.ownerId, input.linkId),
		};

		await revokeLinkWithTrail(flow);
	}

	return { create, list, revoke };
}
