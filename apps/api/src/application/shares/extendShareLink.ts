import type { ShareLinkId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { Transact } from '../shared/transact';
import type { ShareLink, ShareLinksWithTrail } from './shareLinkRepository';

export type ExtendShareLinkDependencies = {
	readonly transact: Transact<ShareLinksWithTrail>;
};

export type ExtendShareLinkInput = {
	readonly ownerId: UserId;
	readonly linkId: ShareLinkId;
	readonly expiresInSeconds: number;
	readonly requestId: string;
};

export type ExtendShareLink = (input: ExtendShareLinkInput) => Promise<ShareLink>;

/** Its address unchanged, so whoever has it keeps it. Only a link still working; a revoked one stays revoked. */
export function buildExtendShareLink({ transact }: ExtendShareLinkDependencies): ExtendShareLink {
	return async function extendShareLink(input: ExtendShareLinkInput): Promise<ShareLink> {
		async function extendWithTrail({ shares, auditLog }: ShareLinksWithTrail): Promise<ShareLink> {
			const extended = await shares.extend(input.ownerId, input.linkId, input.expiresInSeconds);

			if (extended === null) {
				throw new NotFoundError('Share link not found');
			}

			await auditLog.record({ actorId: input.ownerId, action: 'share_link_extended', requestId: input.requestId });

			return extended;
		}

		return transact(input.ownerId, extendWithTrail);
	};
}
