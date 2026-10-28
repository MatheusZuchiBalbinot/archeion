import type { NodeId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { ShareLink, ShareLinkRepository } from './shareLinkRepository';

export type ListShareLinksDependencies = {
	readonly nodes: NodeRepository;
	readonly shares: ShareLinkRepository;
};

export type ListShareLinksInput = {
	readonly ownerId: UserId;
	readonly fileId: NodeId;
};

export type ListShareLinks = (input: ListShareLinksInput) => Promise<ReadonlyArray<ShareLink>>;

export function buildListShareLinks(dependencies: ListShareLinksDependencies): ListShareLinks {
	const { nodes, shares } = dependencies;

	return async function listShareLinks(input: ListShareLinksInput): Promise<ReadonlyArray<ShareLink>> {
		const file = await nodes.findOwnedFile(input.ownerId, input.fileId);

		if (file === null) {
			throw new NotFoundError('File not found');
		}

		return shares.listActive(input.ownerId, file.id);
	};
}
