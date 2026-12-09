import { MAX_ACTIVE_ALBUM_LINKS, type AlbumLinkId, type CollectionId, type UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import { createLinkWithTrail, revokeLinkWithTrail } from '../links/linkLifecycle';
import { createLinkSecrets } from '../links/publicLink';
import type { PasswordHasher } from '../shared/passwordHasher';
import type { Transact } from '../shared/transact';
import type { AlbumLink, AlbumLinkRepository, AlbumLinksWithTrail } from './albumLinkRepository';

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

/** Anything of someone else is a 404. */
export function buildManageAlbumLinks({
	albumLinks,
	transact,
	passwords,
}: ManageAlbumLinksDependencies): ManageAlbumLinks {
	async function create(input: CreateAlbumLinkInput): Promise<CreatedAlbumLink> {
		const { token, tokenHash, passwordHash } = await createLinkSecrets(passwords, input.password);

		return {
			link: await createLinkWithTrail({
				transact,
				ownerId: input.ownerId,
				requestId: input.requestId,
				createdAction: 'album_link_created',
				create: (ports) =>
					ports.albumLinks.create(
						{
							ownerId: input.ownerId,
							collectionId: input.collectionId,
							tokenHash,
							expiresInSeconds: input.expiresInSeconds,
							passwordHash,
						},
						MAX_ACTIVE_ALBUM_LINKS,
					),
			}),
			token,
		};
	}

	async function list(input: AlbumLinksTarget): Promise<ReadonlyArray<AlbumLink>> {
		const links = await albumLinks.listActive(input.ownerId, input.collectionId);

		if (links === null) {
			throw new NotFoundError('Collection not found');
		}

		return links;
	}

	async function revoke(input: RevokeAlbumLinkInput): Promise<void> {
		await revokeLinkWithTrail({
			transact,
			ownerId: input.ownerId,
			requestId: input.requestId,
			revokedAction: 'album_link_revoked',
			revoke: (ports) => ports.albumLinks.revoke(input.ownerId, input.linkId),
		});
	}

	return { create, list, revoke };
}
