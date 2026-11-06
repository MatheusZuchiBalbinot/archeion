import type { NodeId, ShareLinkId, UserId } from '@archeion/shared';

import { revokeLinkWithTrail, type RevokeLinkFlow } from '../links/linkLifecycle';
import type { NodeEventLog } from '../shared/nodeEventLog';
import type { Transact } from '../shared/transact';
import type { ShareLinksWithTrail } from './shareLinkRepository';

export type RevokeShareLinkDependencies = {
	readonly transact: Transact<ShareLinksWithTrail>;
	readonly events: NodeEventLog;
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
	const { transact, events } = dependencies;

	return async function revokeShareLink(input: RevokeShareLinkInput): Promise<void> {
		const flow: RevokeLinkFlow<ShareLinksWithTrail, { readonly fileId: NodeId }> = {
			transact,
			ownerId: input.ownerId,
			requestId: input.requestId,
			revokedAction: 'share_link_revoked',
			revoke: ({ shares }) => shares.revoke(input.ownerId, input.linkId),
		};
		const revoked = await revokeLinkWithTrail(flow);

		if (revoked === null) {
			return;
		}

		await events.record({ kind: 'unshared', ownerId: input.ownerId, nodeId: revoked.fileId });
	};
}
