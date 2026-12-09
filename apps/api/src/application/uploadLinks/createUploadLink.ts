import { MAX_ACTIVE_UPLOAD_LINKS_PER_FOLDER, MAX_UPLOAD_LINK_FILES, type NodeId, type UserId } from '@archeion/shared';

import { createLinkWithTrail } from '../links/linkLifecycle';
import { createLinkSecrets } from '../links/publicLink';
import type { PasswordHasher } from '../shared/passwordHasher';
import type { Transact } from '../shared/transact';
import type { UploadLink, UploadLinksWithTrail } from './uploadLinkRepository';

export type CreateUploadLinkDependencies = {
	readonly transact: Transact<UploadLinksWithTrail>;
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

/** The sender sees the folder's name and nothing else; what they send lands there, never replacing anything. */
export function buildCreateUploadLink({ transact, passwords }: CreateUploadLinkDependencies): CreateUploadLink {
	return async function createUploadLink(input: CreateUploadLinkInput): Promise<CreatedUploadLink> {
		const { token, tokenHash, passwordHash } = await createLinkSecrets(passwords, input.password);

		return {
			link: await createLinkWithTrail({
				transact,
				ownerId: input.ownerId,
				requestId: input.requestId,
				createdAction: 'upload_link_created',
				create: ({ uploadLinks }) =>
					uploadLinks.create(
						{
							ownerId: input.ownerId,
							folderId: input.folderId,
							tokenHash,
							expiresInSeconds: input.expiresInSeconds,
							passwordHash,
							maxFiles: input.maxFiles ?? MAX_UPLOAD_LINK_FILES,
						},
						MAX_ACTIVE_UPLOAD_LINKS_PER_FOLDER,
					),
			}),
			token,
		};
	};
}
