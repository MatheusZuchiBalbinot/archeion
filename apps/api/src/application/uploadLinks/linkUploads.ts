import type { NodeId, NodeName } from '@archeion/shared';

import { NotFoundError, SharePasswordInvalidError } from '../../domain/errors';
import type { CompleteUpload } from '../files/completeUpload';
import type { StartUpload, UploadTicket } from '../files/startUpload';
import type { UploadRepository } from '../files/uploadRepository';
import { hashToken } from '../secureTokens';
import type { PasswordHasher } from '../shares/passwordHasher';
import type { OpenUploadLink, UploadLinkRepository } from './uploadLinkRepository';

export type LinkUploadsDependencies = {
	readonly uploadLinks: UploadLinkRepository;
	readonly passwords: PasswordHasher;
	readonly uploads: UploadRepository;
	readonly startUpload: StartUpload;
	readonly completeUpload: CompleteUpload;
};

export type PublicUploadLinkView = {
	readonly folderName: string;
	readonly requiresPassword: boolean;
	readonly filesLeft: number;
	readonly expiresAt: Date;
};

export type StartLinkUploadInput = {
	readonly token: string;
	readonly password: string | null;
	readonly name: NodeName;
	readonly sizeBytes: number;
};

export type CompleteLinkUploadInput = {
	readonly token: string;
	readonly uploadId: NodeId;
};

export type LinkUploads = {
	readonly resolve: (token: string) => Promise<PublicUploadLinkView>;
	readonly start: (input: StartLinkUploadInput) => Promise<UploadTicket>;
	readonly complete: (input: CompleteLinkUploadInput) => Promise<{ readonly name: string }>;
};

/**
 * Uploads through a link, by someone without an account: the same two halves as the owner's own
 * uploads (a presigned form, then the content check), on the owner's account and into the link's
 * folder only, never replacing a file there. Any failure but a wrong password is the same 404.
 */
export function buildLinkUploads(dependencies: LinkUploadsDependencies): LinkUploads {
	const { uploadLinks, passwords, uploads, startUpload, completeUpload } = dependencies;

	async function findOpenOrFail(token: string): Promise<OpenUploadLink> {
		const link = await uploadLinks.findOpen(hashToken(token));

		if (link === null) {
			throw new NotFoundError('Upload link not found');
		}

		return link;
	}

	// A link with no files left reads as gone, like an expired one.
	async function findTakingFilesOrFail(token: string): Promise<OpenUploadLink> {
		const link = await findOpenOrFail(token);

		if (link.filesLeft === 0) {
			throw new NotFoundError('Upload link not found');
		}

		return link;
	}

	async function resolve(token: string): Promise<PublicUploadLinkView> {
		const link = await findTakingFilesOrFail(token);

		return { folderName: link.folder.name, requiresPassword: link.passwordHash !== null, filesLeft: link.filesLeft, expiresAt: link.expiresAt };
	}

	async function start(input: StartLinkUploadInput): Promise<UploadTicket> {
		const link = await findTakingFilesOrFail(input.token);

		if (link.passwordHash !== null) {
			const isRight = input.password !== null && (await passwords.verify(link.passwordHash, input.password));

			if (!isRight) {
				throw new SharePasswordInvalidError('The password is not right');
			}
		}

		if (!(await uploadLinks.takeFileSlot(link.id))) {
			throw new NotFoundError('Upload link not found');
		}

		const startInput = {
			ownerId: link.ownerId,
			parentId: link.folder.id,
			name: input.name,
			sizeBytes: input.sizeBytes,
			onConflict: 'keepBoth' as const,
		};

		try {
			return await startUpload(startInput);
		} catch (error) {
			await uploadLinks.giveFileSlotBack(link.id);

			throw error;
		}
	}

	// Only an upload started through this link's folder: the upload id alone opens nothing else.
	async function complete(input: CompleteLinkUploadInput): Promise<{ readonly name: string }> {
		const link = await findOpenOrFail(input.token);
		const upload = await uploads.findOwned(link.ownerId, input.uploadId);
		const parentId = upload?.status === 'pending' ? upload.parentId : upload?.file.parentId;

		if (parentId !== link.folder.id) {
			throw new NotFoundError('Upload not found');
		}

		const file = await completeUpload({ ownerId: link.ownerId, uploadId: input.uploadId, source: 'uploadLink' });

		return { name: file.name };
	}

	return { resolve, start, complete };
}
