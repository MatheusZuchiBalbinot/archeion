import type { NodeId, UploadLinkId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import { revokeLinkWithTrail, type RevokeLinkFlow } from '../links/linkLifecycle';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { Transact } from '../shared/transact';
import type { UploadLink, UploadLinkRepository, UploadLinksWithTrail } from './uploadLinkRepository';

export type ListUploadLinksInput = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
};

export type ListUploadLinks = (input: ListUploadLinksInput) => Promise<ReadonlyArray<UploadLink>>;

export type ListUploadLinksDependencies = {
	readonly nodes: NodeRepository;
	readonly uploadLinks: UploadLinkRepository;
};

export type RevokeUploadLinkDependencies = {
	readonly transact: Transact<UploadLinksWithTrail>;
};

export type RevokeUploadLinkInput = {
	readonly ownerId: UserId;
	readonly linkId: UploadLinkId;
	readonly requestId: string;
};

export type RevokeUploadLink = (input: RevokeUploadLinkInput) => Promise<void>;

// A folder of someone else is a 404, not an empty list.
export function buildListUploadLinks(dependencies: ListUploadLinksDependencies): ListUploadLinks {
	const { nodes, uploadLinks } = dependencies;

	return async function listUploadLinks(input: ListUploadLinksInput): Promise<ReadonlyArray<UploadLink>> {
		const folder = await nodes.findOwnedFolder(input.ownerId, input.folderId);

		if (folder === null) {
			throw new NotFoundError('Folder not found');
		}

		return uploadLinks.listActive(input.ownerId, folder.id);
	};
}

// Revoking twice is harmless: the link stays revoked.
export function buildRevokeUploadLink({ transact }: RevokeUploadLinkDependencies): RevokeUploadLink {
	return async function revokeUploadLink(input: RevokeUploadLinkInput): Promise<void> {
		const flow: RevokeLinkFlow<UploadLinksWithTrail, null> = {
			transact,
			ownerId: input.ownerId,
			requestId: input.requestId,
			revokedAction: 'upload_link_revoked',
			revoke: ({ uploadLinks }) => uploadLinks.revoke(input.ownerId, input.linkId),
		};

		await revokeLinkWithTrail(flow);
	};
}
