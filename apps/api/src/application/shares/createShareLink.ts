import { MAX_ACTIVE_SHARE_LINKS_PER_FILE, type NodeId, type UserId } from '@archeion/shared';

import { LinkLimitReachedError, NotFoundError } from '../../domain/errors';
import type { AuditLog } from '../auth/ports';
import type { PasswordHasher } from '../links/passwordHasher';
import { createLinkSecrets } from '../links/publicLink';
import type { NodeEventLog } from '../shared/nodeEventLog';
import type { ProductEvent, ProductEvents } from '../shared/productEvents';
import type { NewShareLink, ShareLink, ShareLinkRepository } from './shareLinkRepository';

export type CreateShareLinkDependencies = {
	readonly shares: ShareLinkRepository;
	readonly auditLog: AuditLog;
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
	const { shares, auditLog, events, passwords, productEvents } = dependencies;

	return async function createShareLink(input: CreateShareLinkInput): Promise<CreatedLink> {
		const { token, tokenHash, passwordHash } = await createLinkSecrets(passwords, input.password);
		const link = await shares.runExclusive(input.ownerId, async (transaction) => {
			const file = await transaction.findOwnedFile(input.fileId);

			if (file === null) {
				throw new NotFoundError('File not found');
			}

			const activeLinks = await transaction.countActive(file.id);
			const isAtLinkLimit = activeLinks >= MAX_ACTIVE_SHARE_LINKS_PER_FILE;

			if (isAtLinkLimit) {
				throw new LinkLimitReachedError('This file has as many active links as it may');
			}

			const newLink: NewShareLink = {
				fileId: file.id,
				ownerId: input.ownerId,
				tokenHash,
				expiresInSeconds: input.expiresInSeconds,
				passwordHash,
				maxAccesses: input.maxAccesses,
			};

			return transaction.create(newLink);
		});

		await auditLog.record({ actorId: input.ownerId, action: 'share_link_created', requestId: input.requestId });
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
