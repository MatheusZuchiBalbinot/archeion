import type { ShareLinkId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { AuditLog } from '../auth/ports';
import type { ShareLinkRepository } from './shareLinkRepository';

export type RevokeShareLinkDependencies = {
	readonly shares: ShareLinkRepository;
	readonly auditLog: AuditLog;
};

export type RevokeShareLinkInput = {
	readonly ownerId: UserId;
	readonly linkId: ShareLinkId;
	readonly requestId: string;
};

export type RevokeShareLink = (input: RevokeShareLinkInput) => Promise<void>;

/**
 * Ends a link at once. Revoking a link twice is a no-op, not an error.
 */
export function buildRevokeShareLink(dependencies: RevokeShareLinkDependencies): RevokeShareLink {
	const { shares, auditLog } = dependencies;

	return async function revokeShareLink(input: RevokeShareLinkInput): Promise<void> {
		const outcome = await shares.revoke(input.ownerId, input.linkId);

		if (outcome === 'notFound') {
			throw new NotFoundError('Share link not found');
		}

		if (outcome === 'revoked') {
			await auditLog.record({ actorId: input.ownerId, action: 'share_link_revoked', requestId: input.requestId });
		}
	};
}
