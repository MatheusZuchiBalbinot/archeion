import { NotFoundError } from '../../domain/errors';
import { DOWNLOAD_URL_TTL_SECONDS, type DownloadUrlSigner, type SignedDownload } from '../files/downloadUrlSigner';
import type { GetDownloadUrlInput } from '../files/getDownloadUrl';
import type { NodeRepository } from '../nodes/nodeRepository';

export type GetTrashedFileUrlDependencies = {
	readonly nodes: NodeRepository;
	readonly signer: DownloadUrlSigner;
};

export type GetTrashedFileUrl = (input: GetDownloadUrlInput) => Promise<SignedDownload>;

/**
 * A short-lived link to a file in the trash, for its owner alone: to look at it before restoring
 * it or deleting it for good. Nothing public reaches it; the links of a trashed item are revoked.
 */
export function buildGetTrashedFileUrl({ nodes, signer }: GetTrashedFileUrlDependencies): GetTrashedFileUrl {
	return async function getTrashedFileUrl(input: GetDownloadUrlInput): Promise<SignedDownload> {
		const file = await nodes.findOwnedTrashedFile(input.ownerId, input.fileId);

		if (file === null) {
			throw new NotFoundError('File not found in the trash');
		}

		return signer.sign(file, DOWNLOAD_URL_TTL_SECONDS);
	};
}
