import { MAX_ACTIVE_FOLDER_LINKS_PER_FOLDER, type FolderLinkId, type NodeId, type UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import { createLinkWithTrail, revokeLinkWithTrail } from '../links/linkLifecycle';
import { createLinkSecrets } from '../links/publicLink';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { OwnedFolder } from '../shared/ownedTarget';
import type { PasswordHasher } from '../shared/passwordHasher';
import type { Transact } from '../shared/transact';
import type { FolderLink, FolderLinkRepository, FolderLinksWithTrail } from './folderLinkRepository';

export type ManageFolderLinksDependencies = {
	readonly nodes: NodeRepository;
	readonly folderLinks: FolderLinkRepository;
	readonly transact: Transact<FolderLinksWithTrail>;
	readonly passwords: PasswordHasher;
};

export type CreateFolderLinkInput = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
	readonly expiresInSeconds: number;
	readonly password: string | null;
	readonly requestId: string;
};

export type CreatedFolderLink = {
	readonly link: FolderLink;
	// Returned this once; only its hash is stored.
	readonly token: string;
};

export type RevokeFolderLinkInput = {
	readonly ownerId: UserId;
	readonly linkId: FolderLinkId;
	readonly requestId: string;
};

export type ManageFolderLinks = {
	readonly create: (input: CreateFolderLinkInput) => Promise<CreatedFolderLink>;
	readonly list: (input: OwnedFolder) => Promise<ReadonlyArray<FolderLink>>;
	// Revoking twice is a no-op, not an error.
	readonly revoke: (input: RevokeFolderLinkInput) => Promise<void>;
};

/** Anything of someone else is a 404. */
export function buildManageFolderLinks({
	nodes,
	folderLinks,
	transact,
	passwords,
}: ManageFolderLinksDependencies): ManageFolderLinks {
	async function create(input: CreateFolderLinkInput): Promise<CreatedFolderLink> {
		const { token, tokenHash, passwordHash } = await createLinkSecrets(passwords, input.password);

		return {
			link: await createLinkWithTrail({
				transact,
				ownerId: input.ownerId,
				requestId: input.requestId,
				createdAction: 'folder_link_created',
				create: (ports) =>
					ports.folderLinks.create(
						{
							ownerId: input.ownerId,
							folderId: input.folderId,
							tokenHash,
							expiresInSeconds: input.expiresInSeconds,
							passwordHash,
						},
						MAX_ACTIVE_FOLDER_LINKS_PER_FOLDER,
					),
			}),
			token,
		};
	}

	async function list(input: OwnedFolder): Promise<ReadonlyArray<FolderLink>> {
		const folder = await nodes.findOwnedFolder(input.ownerId, input.folderId);

		if (folder === null) {
			throw new NotFoundError('Folder not found');
		}

		return folderLinks.listActive(input.ownerId, folder.id);
	}

	async function revoke(input: RevokeFolderLinkInput): Promise<void> {
		await revokeLinkWithTrail({
			transact,
			ownerId: input.ownerId,
			requestId: input.requestId,
			revokedAction: 'folder_link_revoked',
			revoke: (ports) => ports.folderLinks.revoke(input.ownerId, input.linkId),
		});
	}

	return { create, list, revoke };
}
