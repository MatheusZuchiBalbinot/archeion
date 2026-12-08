import { MAX_ACTIVE_SHARE_LINKS_PER_FILE, type NodeId, type UserId } from '@archeion/shared';

import { createLinkWithTrail, type CreateLinkFlow } from '../links/linkLifecycle';
import { createLinkSecrets } from '../links/publicLink';
import type { NodeEventLog } from '../shared/nodeEventLog';
import type { PasswordHasher } from '../shared/passwordHasher';
import type { ProductEvent, ProductEvents } from '../shared/productEvents';
import type { Transact } from '../shared/transact';
import type { NewShareLink, ShareLink, ShareLinksWithTrail } from './shareLinkRepository';

export type CreateShareLinkDependencies = {
	readonly transact: Transact<ShareLinksWithTrail>;
	readonly events: NodeEventLog;
	readonly passwords: PasswordHasher;
	readonly productEvents: ProductEvents;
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
	const { transact, events, passwords, productEvents } = dependencies;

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
			create: ({ shares }) => shares.create(newLink, MAX_ACTIVE_SHARE_LINKS_PER_FILE),
		};
		const link = await createLinkWithTrail(flow);

		await events.record({ kind: 'shared', ownerId: input.ownerId, nodeId: input.fileId });
		const created: ProductEvent = {
			name: 'share_link_created',
			ownerId: input.ownerId,
			hasPassword: input.password !== null,
			expiresInSeconds: input.expiresInSeconds,
		};

		productEvents.record(created);

		return { link, token };
	};
}
