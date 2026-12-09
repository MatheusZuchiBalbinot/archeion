import { NotFoundError } from '../../domain/errors';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { OwnedFile } from '../shared/ownedTarget';
import { DOWNLOAD_URL_TTL_SECONDS, type DownloadUrlSigner, type SignedDownload } from './downloadUrlSigner';

export type GetDownloadUrlDependencies = {
	readonly nodes: NodeRepository;
	readonly signer: DownloadUrlSigner;
};

export type GetDownloadUrl = (input: OwnedFile) => Promise<SignedDownload>;

export function buildGetDownloadUrl(dependencies: GetDownloadUrlDependencies): GetDownloadUrl {
	const { nodes, signer } = dependencies;

	return async function getDownloadUrl(input: OwnedFile): Promise<SignedDownload> {
		const file = await nodes.findOwnedFile(input.ownerId, input.fileId);

		if (file === null) {
			throw new NotFoundError('File not found');
		}

		return signer.sign(file, DOWNLOAD_URL_TTL_SECONDS);
	};
}
