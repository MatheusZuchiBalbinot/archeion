import type { NodeId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { NodeRepository } from '../nodes/nodeRepository';
import { DOWNLOAD_URL_TTL_SECONDS, type DownloadUrlSigner, type SignedDownload } from './downloadUrlSigner';

export type GetDownloadUrlDependencies = {
	readonly nodes: NodeRepository;
	readonly signer: DownloadUrlSigner;
};

export type GetDownloadUrlInput = {
	readonly ownerId: UserId;
	readonly fileId: NodeId;
};

export type GetDownloadUrl = (input: GetDownloadUrlInput) => Promise<SignedDownload>;

export function buildGetDownloadUrl(dependencies: GetDownloadUrlDependencies): GetDownloadUrl {
	const { nodes, signer } = dependencies;

	return async function getDownloadUrl(input: GetDownloadUrlInput): Promise<SignedDownload> {
		const file = await nodes.findOwnedFile(input.ownerId, input.fileId);

		if (file === null) {
			throw new NotFoundError('File not found');
		}

		return signer.sign(file, DOWNLOAD_URL_TTL_SECONDS);
	};
}
