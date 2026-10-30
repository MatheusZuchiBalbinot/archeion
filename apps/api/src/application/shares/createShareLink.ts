import { MAX_ACTIVE_SHARE_LINKS_PER_FILE, type NodeId, type UserId } from '@archeion/shared';

import { NotFoundError, ShareLinkLimitReachedError } from '../../domain/errors';
import type { NodeEventLog } from '../activity/nodeEventLog';
import type { AuditLog } from '../auth/ports';
import { generateToken, hashToken } from '../secureTokens';
import type { PasswordHasher } from './passwordHasher';
import type { NewShareLink, ShareLink, ShareLinkRepository } from './shareLinkRepository';

export type CreateShareLinkDependencies = {
	readonly shares: ShareLinkRepository;
	readonly auditLog: AuditLog;
	readonly events: NodeEventLog;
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
 * A link to one file, for anyone who has it, until it expires. Folders are not shared in the
 * first cut (PLAN.md, Fase 9).
 */
export function buildCreateShareLink(dependencies: CreateShareLinkDependencies): CreateShareLink {
	const { shares, auditLog, events, passwords } = dependencies;

	return async function createShareLink(input: CreateShareLinkInput): Promise<CreatedLink> {
		const token = generateToken();
		// Hashed before taking the owner's lock: Argon2 is slow on purpose, and the lock need not wait for it.
		const passwordHash = input.password === null ? null : await passwords.hash(input.password);
		const link = await shares.runExclusive(input.ownerId, async (transaction) => {
			const file = await transaction.findOwnedFile(input.fileId);

			if (file === null) {
				throw new NotFoundError('File not found');
			}

			if ((await transaction.countActive(file.id)) >= MAX_ACTIVE_SHARE_LINKS_PER_FILE) {
				throw new ShareLinkLimitReachedError('This file has as many active links as it may');
			}

			const newLink: NewShareLink = {
				fileId: file.id,
				createdBy: input.ownerId,
				tokenHash: hashToken(token),
				expiresInSeconds: input.expiresInSeconds,
				passwordHash,
				maxAccesses: input.maxAccesses,
			};

			return transaction.create(newLink);
		});

		await auditLog.record({ actorId: input.ownerId, action: 'share_link_created', requestId: input.requestId });
		await events.record({ kind: 'shared', ownerId: input.ownerId, nodeId: input.fileId });

		return { link, token };
	};
}
