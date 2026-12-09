import { MAX_ACTIVE_SHARE_LINKS_PER_FILE, type NodeId, type UserId } from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import { createLinkWithTrail, type LinkCreation } from '../links/linkLifecycle';
import { createLinkSecrets } from '../links/publicLink';
import type { PasswordHasher } from '../shared/passwordHasher';
import type { Transact } from '../shared/transact';
import type { ShareLink, ShareLinksWithTrail } from './shareLinkRepository';

export type CreateShareLinkDependencies = {
	readonly transact: Transact<ShareLinksWithTrail>;
	readonly passwords: PasswordHasher;
};

export type CreateShareLinkInput = {
	readonly ownerId: UserId;
	readonly fileId: NodeId;
	readonly expiresInSeconds: number;
	// Null for a link that opens without one.
	readonly password: string | null;
	// Null for no limit.
	readonly maxAccesses: number | null;
	readonly requestId: string;
};

export type CreatedLink = {
	readonly link: ShareLink;
	// Only its hash is stored, so a lost link cannot be shown again.
	readonly token: string;
};

export type CreateShareLink = (input: CreateShareLinkInput) => Promise<CreatedLink>;

/** Until it expires. Folders are shared by a folder link instead. */
export function buildCreateShareLink(dependencies: CreateShareLinkDependencies): CreateShareLink {
	const { transact, passwords } = dependencies;

	return async function createShareLink(input: CreateShareLinkInput): Promise<CreatedLink> {
		const { token, tokenHash, passwordHash } = await createLinkSecrets(passwords, input.password);
		const link = await createLinkWithTrail({
			transact,
			ownerId: input.ownerId,
			requestId: input.requestId,
			createdAction: 'share_link_created',
			create: createAndTell,
		});

		return { link, token };

		async function createAndTell({ shares, events }: ShareLinksWithTrail): Promise<LinkCreation<ShareLink>> {
			const creation = await shares.create(
				{
					fileId: input.fileId,
					ownerId: input.ownerId,
					tokenHash,
					expiresInSeconds: input.expiresInSeconds,
					passwordHash,
					maxAccesses: input.maxAccesses,
				},
				MAX_ACTIVE_SHARE_LINKS_PER_FILE,
			);

			if (creation.status === STATUS.created) {
				const { ownerId, fileId, expiresInSeconds } = input;

				await events.publish({
					type: 'share_link_created',
					ownerId,
					fileId,
					hasPassword: passwordHash !== null,
					expiresInSeconds,
				});
			}

			return creation;
		}
	};
}
