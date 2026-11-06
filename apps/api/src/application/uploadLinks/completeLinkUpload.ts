import type { NodeId } from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import { NotFoundError } from '../../domain/errors';
import type { CompleteUpload } from '../files/completeUpload';
import type { UploadRepository } from '../files/uploadRepository';
import { findOpenUploadLink } from './openUploadLink';
import type { UploadLinkRepository } from './uploadLinkRepository';

export type CompleteLinkUploadDependencies = {
	readonly uploadLinks: UploadLinkRepository;
	readonly uploads: UploadRepository;
	readonly completeUpload: CompleteUpload;
};

export type CompleteLinkUploadInput = {
	readonly token: string;
	readonly uploadId: NodeId;
};

export type CompletedLinkUpload = {
	readonly name: string;
};

export type CompleteLinkUpload = (input: CompleteLinkUploadInput) => Promise<CompletedLinkUpload>;

/**
 * The content check of an upload through a link. Only an upload started into this link's folder:
 * the upload id alone opens nothing else.
 */
export function buildCompleteLinkUpload({ uploadLinks, uploads, completeUpload }: CompleteLinkUploadDependencies): CompleteLinkUpload {
	return async function completeLinkUpload(input: CompleteLinkUploadInput): Promise<CompletedLinkUpload> {
		const link = await findOpenUploadLink(uploadLinks, input.token);
		const upload = await uploads.findOwned(link.ownerId, input.uploadId);
		const parentId = upload?.status === STATUS.pending ? upload.parentId : upload?.file.parentId;

		if (parentId !== link.folder.id) {
			throw new NotFoundError('Upload not found');
		}

		const file = await completeUpload({ ownerId: link.ownerId, uploadId: input.uploadId, source: 'uploadLink' });

		return { name: file.name };
	};
}
