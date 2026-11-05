import { MAX_ACTIVE_UPLOAD_LINKS_PER_FOLDER, MAX_UPLOAD_LINK_FILES, type NodeId, type UserId } from '@archeion/shared';

import { LinkLimitReachedError, NotFoundError } from '../../domain/errors';
import type { AuditLog } from '../auth/ports';
import type { PasswordHasher } from '../links/passwordHasher';
import { createLinkSecrets } from '../links/publicLink';
import type { UploadLink, UploadLinkRepository } from './uploadLinkRepository';

export type CreateUploadLinkDependencies = {
	readonly uploadLinks: UploadLinkRepository;
	readonly auditLog: AuditLog;
	readonly passwords: PasswordHasher;
};

export type CreateUploadLinkInput = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
	readonly expiresInSeconds: number;
	readonly password: string | null;
	// Null for as many as a link may take.
	readonly maxFiles: number | null;
	readonly requestId: string;
};

export type CreatedUploadLink = {
	readonly link: UploadLink;
	// Returned this once; only its hash is stored.
	readonly token: string;
};

export type CreateUploadLink = (input: CreateUploadLinkInput) => Promise<CreatedUploadLink>;

/**
 * A link for someone without an account to send files into one of the owner's folders. They see
 * the folder's name and nothing else; what they send lands there, never replacing anything.
 */
export function buildCreateUploadLink({ uploadLinks, auditLog, passwords }: CreateUploadLinkDependencies): CreateUploadLink {
	return async function createUploadLink(input: CreateUploadLinkInput): Promise<CreatedUploadLink> {
		const { token, tokenHash, passwordHash } = await createLinkSecrets(passwords, input.password);
		const link = await uploadLinks.runExclusive(input.ownerId, async (transaction) => {
			const folder = await transaction.findOwnedFolder(input.folderId);

			if (folder === null) {
				throw new NotFoundError('Folder not found');
			}

			const activeLinks = await transaction.countActive(folder.id);
			const isAtLinkLimit = activeLinks >= MAX_ACTIVE_UPLOAD_LINKS_PER_FOLDER;

			if (isAtLinkLimit) {
				throw new LinkLimitReachedError('This folder has as many active links as it may');
			}

			const newLink = {
				ownerId: input.ownerId,
				folderId: folder.id,
				tokenHash,
				expiresInSeconds: input.expiresInSeconds,
				passwordHash,
				maxFiles: input.maxFiles ?? MAX_UPLOAD_LINK_FILES,
			};

			return transaction.create(newLink);
		});

		await auditLog.record({ actorId: input.ownerId, action: 'upload_link_created', requestId: input.requestId });

		return { link, token };
	};
}
