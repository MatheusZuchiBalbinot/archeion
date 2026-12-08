import type { NodeId, ShareLinkId, UserId } from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import { revokeLinkWithTrail, type LinkRevocation, type RevokeLinkFlow } from '../links/linkLifecycle';
import type { Transact } from '../shared/transact';
import type { ShareLinksWithTrail } from './shareLinkRepository';

export type RevokeShareLinkDependencies = {
	readonly transact: Transact<ShareLinksWithTrail>;
};

export type RevokeShareLinkInput = {
	readonly ownerId: UserId;
	readonly linkId: ShareLinkId;
	readonly requestId: string;
};

export type RevokeShareLink = (input: RevokeShareLinkInput) => Promise<void>;

type Revoked = { readonly fileId: NodeId };

/**
 * Ends a link at once. Revoking a link twice is a no-op, not an error.
 */
export function buildRevokeShareLink(dependencies: RevokeShareLinkDependencies): RevokeShareLink {
	const { transact } = dependencies;

	return async function revokeShareLink(input: RevokeShareLinkInput): Promise<void> {
		const flow: RevokeLinkFlow<ShareLinksWithTrail, Revoked> = {
			transact,
			ownerId: input.ownerId,
			requestId: input.requestId,
			revokedAction: 'share_link_revoked',
			revoke: revokeAndTell,
		};

		await revokeLinkWithTrail(flow);

		async function revokeAndTell({ shares, events }: ShareLinksWithTrail): Promise<LinkRevocation<Revoked>> {
			const revocation = await shares.revoke(input.ownerId, input.linkId);

			if (revocation.status === STATUS.revoked) {
				await events.publish({ type: 'share_link_revoked', ownerId: input.ownerId, fileId: revocation.revoked.fileId });
			}

			return revocation;
		}
	};
}
