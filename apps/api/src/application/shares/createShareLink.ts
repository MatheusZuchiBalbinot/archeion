import { MAX_ACTIVE_SHARE_LINKS_PER_FILE, type NodeId, type UserId } from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import { createLinkWithTrail, type CreateLinkFlow, type LinkCreation } from '../links/linkLifecycle';
import { createLinkSecrets } from '../links/publicLink';
import type { PasswordHasher } from '../shared/passwordHasher';
import type { Transact } from '../shared/transact';
import type { NewShareLink, ShareLink, ShareLinksWithTrail } from './shareLinkRepository';

export type CreateShareLinkDependencies = {
	readonly transact: Transact<ShareLinksWithTrail>;
	readonly passwords: PasswordHasher;
};

export type CreateShareLinkInput = {
	readonly ownerId: UserId;
	readonly fileId: NodeId;
	readonly expiresInSeconds: number;
	// Asked of whoever opens the link; null for a link that opens without one.
	readonly password: string | null;
	// How many times the link may hand out the file; null for no limit.
	readonly maxAccesses: number | null;
	readonly requestId: string;
};

export type CreatedLink = {
	readonly link: ShareLink;
	// Returned this once; only its hash is stored, so a lost link cannot be shown again.
	readonly token: string;
};

export type CreateShareLink = (input: CreateShareLinkInput) => Promise<CreatedLink>;

/**
 * A link to one file, for anyone who has it, until it expires. Folders are not shared by link.
 */
export function buildCreateShareLink(dependencies: CreateShareLinkDependencies): CreateShareLink {
	const { transact, passwords } = dependencies;

	return async function createShareLink(input: CreateShareLinkInput): Promise<CreatedLink> {
		const { token, tokenHash, passwordHash } = await createLinkSecrets(passwords, input.password);
		const newLink: NewShareLink = {
			fileId: input.fileId,
			ownerId: input.ownerId,
			tokenHash,
			expiresInSeconds: input.expiresInSeconds,
			passwordHash,
			maxAccesses: input.maxAccesses,
		};
		const flow: CreateLinkFlow<ShareLinksWithTrail, ShareLink> = {
			transact,
			ownerId: input.ownerId,
			requestId: input.requestId,
			createdAction: 'share_link_created',
			create: createAndTell,
		};
		const link = await createLinkWithTrail(flow);

		return { link, token };

		async function createAndTell({ shares, events }: ShareLinksWithTrail): Promise<LinkCreation<ShareLink>> {
			const creation = await shares.create(newLink, MAX_ACTIVE_SHARE_LINKS_PER_FILE);

			if (creation.status === STATUS.created) {
				const { ownerId, fileId, expiresInSeconds } = input;

				await events.publish({ type: 'share_link_created', ownerId, fileId, hasPassword: passwordHash !== null, expiresInSeconds });
			}

			return creation;
		}
	};
}
