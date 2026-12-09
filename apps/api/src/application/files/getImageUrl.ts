import { FILE_CATEGORY, fileCategoryOfContentType } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { OwnedFile } from '../shared/ownedTarget';
import { DOWNLOAD_URL_TTL_SECONDS, type DownloadUrlSigner, type SignedDownload } from './downloadUrlSigner';

export type GetImageUrlDependencies = {
	readonly nodes: NodeRepository;
	readonly signer: DownloadUrlSigner;
};

export type GetImageUrl = (input: OwnedFile) => Promise<SignedDownload>;

/**
 * A thumbnail, or the image in the viewer. Only for images, so its own, looser limit is never a way around the limit of
 * downloads.
 */
export function buildGetImageUrl(dependencies: GetImageUrlDependencies): GetImageUrl {
	const { nodes, signer } = dependencies;

	return async function getImageUrl(input: OwnedFile): Promise<SignedDownload> {
		const file = await nodes.findOwnedFile(input.ownerId, input.fileId);
		const isImage = file !== null && fileCategoryOfContentType(file.contentType) === FILE_CATEGORY.image;

		if (file === null || !isImage) {
			throw new NotFoundError('Image not found');
		}

		return signer.sign(file, DOWNLOAD_URL_TTL_SECONDS);
	};
}
