import type { NodeId } from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import { NotFoundError } from '../../domain/errors';
import { discardPendingUpload, type DiscardUploadDependencies } from '../files/discardUpload';
import { findOpenUploadLink } from './openUploadLink';
import type { UploadLinkRepository } from './uploadLinkRepository';

export type DiscardLinkUploadDependencies = DiscardUploadDependencies & {
	readonly uploadLinks: UploadLinkRepository;
};

export type DiscardLinkUploadInput = {
	readonly token: string;
	readonly uploadId: NodeId;
};

export type DiscardLinkUpload = (input: DiscardLinkUploadInput) => Promise<void>;

/**
 * An upload the sender canceled, or whose bytes never reached the storage: its name, the link's
 * slot and the owner's bytes free at once, instead of after the form expires, so sending the file
 * again finds no invisible item holding them. Only a pending upload into this link's folder; one
 * that became a file stays one.
 */
export function buildDiscardLinkUpload(dependencies: DiscardLinkUploadDependencies): DiscardLinkUpload {
	return async function discardLinkUpload(input: DiscardLinkUploadInput): Promise<void> {
		const link = await findOpenUploadLink(dependencies.uploadLinks, input.token);
		const upload = await dependencies.uploads.findOwned(link.ownerId, input.uploadId);
		const isPendingHere = upload?.status === STATUS.pending && upload.parentId === link.folder.id;

		if (!isPendingHere) {
			throw new NotFoundError('Upload not found');
		}

		await discardPendingUpload(dependencies, link.ownerId, upload);
	};
}
