import type { NodeName } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { StartUpload, UploadTicket } from '../files/startUpload';
import { STALE_UPLOAD_GRACE_SECONDS } from '../files/uploadPolicy';
import type { UploadRepository } from '../files/uploadRepository';
import { openPublicLink } from '../links/publicLink';
import type { PasswordHasher } from '../shared/passwordHasher';
import type { OpenUploadLink, UploadLinkRepository } from './uploadLinkRepository';

export type StartLinkUploadDependencies = {
	readonly uploadLinks: UploadLinkRepository;
	readonly passwords: PasswordHasher;
	readonly uploads: UploadRepository;
	readonly startUpload: StartUpload;
};

export type StartLinkUploadInput = {
	readonly token: string;
	readonly password: string | null;
	readonly name: NodeName;
	readonly sizeBytes: number;
};

export type StartLinkUpload = (input: StartLinkUploadInput) => Promise<UploadTicket>;

/**
 * An upload by someone without an account: the same presigned form as the owner's, on the owner's
 * account and into the link's folder only, never replacing a file there. It takes one of the
 * link's slots, which comes back if the upload never becomes a file.
 */
export function buildStartLinkUpload({ uploadLinks, passwords, uploads, startUpload }: StartLinkUploadDependencies): StartLinkUpload {
	return async function startLinkUpload(input: StartLinkUploadInput): Promise<UploadTicket> {
		const find = (tokenHash: string): Promise<OpenUploadLink | null> => uploadLinks.findOpen(tokenHash);
		// Before anything is written: a wrong password changes nothing.
		const link = await openPublicLink({ find, passwords, token: input.token, password: input.password });

		// An upload abandoned through the link gives its slot back before one is taken. Taking it is the
		// check of the slots left, in one statement.
		await uploads.releaseStale(link.ownerId, STALE_UPLOAD_GRACE_SECONDS);

		const hasSlot = await uploadLinks.takeFileSlot(link.id);

		if (!hasSlot) {
			throw new NotFoundError('Upload link not found');
		}

		const startInput = {
			ownerId: link.ownerId,
			parentId: link.folder.id,
			name: input.name,
			sizeBytes: input.sizeBytes,
			onConflict: 'keepBoth' as const,
			uploadLinkId: link.id,
		};

		try {
			return await startUpload(startInput);
		} catch (error) {
			await uploadLinks.giveFileSlotBack(link.id);

			throw error;
		}
	};
}
