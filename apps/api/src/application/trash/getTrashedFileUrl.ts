import { NotFoundError } from '../../domain/errors';
import { DOWNLOAD_URL_TTL_SECONDS, type DownloadUrlSigner, type SignedDownload } from '../files/downloadUrlSigner';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { OwnedFile } from '../shared/ownedTarget';

export type GetTrashedFileUrlDependencies = {
	readonly nodes: NodeRepository;
	readonly signer: DownloadUrlSigner;
};

export type GetTrashedFileUrl = (input: OwnedFile) => Promise<SignedDownload>;

/**
 * For its owner alone, to look at it before restoring or deleting it. Nothing public reaches it: the links of a trashed
 * item are revoked.
 */
export function buildGetTrashedFileUrl({ nodes, signer }: GetTrashedFileUrlDependencies): GetTrashedFileUrl {
	return async function getTrashedFileUrl(input: OwnedFile): Promise<SignedDownload> {
		const file = await nodes.findOwnedTrashedFile(input.ownerId, input.fileId);

		if (file === null) {
			throw new NotFoundError('File not found in the trash');
		}

		return signer.sign(file, DOWNLOAD_URL_TTL_SECONDS);
	};
}
