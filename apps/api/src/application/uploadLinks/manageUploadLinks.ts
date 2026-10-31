import type { NodeId, UploadLinkId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { AuditLog } from '../auth/ports';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { UploadLink, UploadLinkRepository } from './uploadLinkRepository';

export type ListUploadLinks = (input: { readonly ownerId: UserId; readonly folderId: NodeId }) => Promise<ReadonlyArray<UploadLink>>;

export type RevokeUploadLinkInput = {
	readonly ownerId: UserId;
	readonly linkId: UploadLinkId;
	readonly requestId: string;
};

export type RevokeUploadLink = (input: RevokeUploadLinkInput) => Promise<void>;

// A folder of someone else is a 404, not an empty list.
export function buildListUploadLinks(dependencies: { readonly nodes: NodeRepository; readonly uploadLinks: UploadLinkRepository }): ListUploadLinks {
	const { nodes, uploadLinks } = dependencies;

	return async function listUploadLinks(input): Promise<ReadonlyArray<UploadLink>> {
		const folder = await nodes.findOwnedFolder(input.ownerId, input.folderId);

		if (folder === null) {
			throw new NotFoundError('Folder not found');
		}

		return uploadLinks.listActive(input.ownerId, folder.id);
	};
}

// Revoking twice is harmless: the link stays revoked.
export function buildRevokeUploadLink(dependencies: { readonly uploadLinks: UploadLinkRepository; readonly auditLog: AuditLog }): RevokeUploadLink {
	const { uploadLinks, auditLog } = dependencies;

	return async function revokeUploadLink(input: RevokeUploadLinkInput): Promise<void> {
		const outcome = await uploadLinks.revoke(input.ownerId, input.linkId);

		if (outcome === 'notFound') {
			throw new NotFoundError('Upload link not found');
		}

		if (outcome === 'revoked') {
			await auditLog.record({ actorId: input.ownerId, action: 'upload_link_revoked', requestId: input.requestId });
		}
	};
}
