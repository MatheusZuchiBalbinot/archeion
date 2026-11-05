import type { NodeName } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { StartUpload, UploadTicket } from '../files/startUpload';
import { STALE_UPLOAD_GRACE_SECONDS } from '../files/uploadPolicy';
import type { UploadRepository } from '../files/uploadRepository';
import type { PasswordHasher } from '../links/passwordHasher';
import { checkLinkPassword } from '../links/publicLink';
import { findOpenUploadLink, findUploadLinkTakingFiles } from './openUploadLink';
import type { UploadLinkRepository } from './uploadLinkRepository';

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
		// First, so an upload abandoned through the link gives its slot back before the link is
		// judged full.
		const openLink = await findOpenUploadLink(uploadLinks, input.token);

		await uploads.releaseStale(openLink.ownerId, STALE_UPLOAD_GRACE_SECONDS);

		const link = await findUploadLinkTakingFiles(uploadLinks, input.token);

		await checkLinkPassword(passwords, link.passwordHash, input.password);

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
