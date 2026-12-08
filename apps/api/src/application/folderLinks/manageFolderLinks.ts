import { MAX_ACTIVE_FOLDER_LINKS_PER_FOLDER, type FolderLinkId, type NodeId, type UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import { createLinkWithTrail, revokeLinkWithTrail, type CreateLinkFlow, type RevokeLinkFlow } from '../links/linkLifecycle';
import { createLinkSecrets } from '../links/publicLink';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { PasswordHasher } from '../shared/passwordHasher';
import type { Transact } from '../shared/transact';
import type { FolderLink, FolderLinkRepository, FolderLinksWithTrail, NewFolderLink } from './folderLinkRepository';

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

export type FolderLinksTarget = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
};

export type RevokeFolderLinkInput = {
	readonly ownerId: UserId;
	readonly linkId: FolderLinkId;
	readonly requestId: string;
};

export type ManageFolderLinks = {
	readonly create: (input: CreateFolderLinkInput) => Promise<CreatedFolderLink>;
	readonly list: (input: FolderLinksTarget) => Promise<ReadonlyArray<FolderLink>>;
	// Revoking twice is a no-op, not an error.
	readonly revoke: (input: RevokeFolderLinkInput) => Promise<void>;
};

/**
 * The links that open one of the owner's folders to anyone holding them, to look through and
 * download from: make one, list the working ones, end one. Anything of someone else is a 404.
 */
export function buildManageFolderLinks({ nodes, folderLinks, transact, passwords }: ManageFolderLinksDependencies): ManageFolderLinks {
	async function create(input: CreateFolderLinkInput): Promise<CreatedFolderLink> {
		const { token, tokenHash, passwordHash } = await createLinkSecrets(passwords, input.password);
		const newLink: NewFolderLink = {
			ownerId: input.ownerId,
			folderId: input.folderId,
			tokenHash,
			expiresInSeconds: input.expiresInSeconds,
			passwordHash,
		};
		const flow: CreateLinkFlow<FolderLinksWithTrail, FolderLink> = {
			transact,
			ownerId: input.ownerId,
			requestId: input.requestId,
			createdAction: 'folder_link_created',
			create: (ports) => ports.folderLinks.create(newLink, MAX_ACTIVE_FOLDER_LINKS_PER_FOLDER),
		};

		return { link: await createLinkWithTrail(flow), token };
	}

	async function list(input: FolderLinksTarget): Promise<ReadonlyArray<FolderLink>> {
		const folder = await nodes.findOwnedFolder(input.ownerId, input.folderId);

		if (folder === null) {
			throw new NotFoundError('Folder not found');
		}

		return folderLinks.listActive(input.ownerId, folder.id);
	}

	async function revoke(input: RevokeFolderLinkInput): Promise<void> {
		const flow: RevokeLinkFlow<FolderLinksWithTrail, null> = {
			transact,
			ownerId: input.ownerId,
			requestId: input.requestId,
			revokedAction: 'folder_link_revoked',
			revoke: (ports) => ports.folderLinks.revoke(input.ownerId, input.linkId),
		};

		await revokeLinkWithTrail(flow);
	}

	return { create, list, revoke };
}
