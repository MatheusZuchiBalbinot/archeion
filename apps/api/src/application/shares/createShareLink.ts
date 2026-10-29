import { MAX_ACTIVE_SHARE_LINKS_PER_FILE, type NodeId, type UserId } from '@archeion/shared';

import { NotFoundError, ShareLinkLimitReachedError } from '../../domain/errors';
import type { NodeEventLog } from '../activity/nodeEventLog';
import type { AuditLog } from '../auth/ports';
import { generateToken, hashToken } from '../secureTokens';
import type { ShareLink, ShareLinkRepository } from './shareLinkRepository';

export type CreateShareLinkDependencies = {
	readonly shares: ShareLinkRepository;
	readonly auditLog: AuditLog;
	readonly events: NodeEventLog;
};

export type CreateShareLinkInput = {
	readonly ownerId: UserId;
	readonly fileId: NodeId;
	readonly expiresInSeconds: number;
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
	const { shares, auditLog, events } = dependencies;

	return async function createShareLink(input: CreateShareLinkInput): Promise<CreatedLink> {
		const token = generateToken();
		const link = await shares.runExclusive(input.ownerId, async (transaction) => {
			const file = await transaction.findOwnedFile(input.fileId);

			if (file === null) {
				throw new NotFoundError('File not found');
			}

			if ((await transaction.countActive(file.id)) >= MAX_ACTIVE_SHARE_LINKS_PER_FILE) {
				throw new ShareLinkLimitReachedError('This file has as many active links as it may');
			}

			return transaction.create({ fileId: file.id, createdBy: input.ownerId, tokenHash: hashToken(token), expiresInSeconds: input.expiresInSeconds });
		});

		await auditLog.record({ actorId: input.ownerId, action: 'share_link_created', requestId: input.requestId });
		await events.record({ kind: 'shared', ownerId: input.ownerId, nodeId: input.fileId });

		return { link, token };
	};
}
