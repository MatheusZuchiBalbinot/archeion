import { checkLinkPassword, requiresPassword } from '../links/publicLink';
import type { PasswordHasher } from '../shared/passwordHasher';
import { findUploadLinkTakingFiles } from './openUploadLink';
import type { PublicUploadLinkView } from './resolveUploadLink';
import type { UploadLinkRepository } from './uploadLinkRepository';

export type UnlockUploadLinkDependencies = {
	readonly uploadLinks: UploadLinkRepository;
	readonly passwords: PasswordHasher;
};

export type UnlockUploadLinkInput = {
	readonly token: string;
	readonly password: string | null;
};

export type UnlockUploadLink = (input: UnlockUploadLinkInput) => Promise<PublicUploadLinkView>;

/**
 * Where an upload link behind a password sends the files, told only for the right password. Each
 * file still carries the password when it is sent.
 */
export function buildUnlockUploadLink(dependencies: UnlockUploadLinkDependencies): UnlockUploadLink {
	const { uploadLinks, passwords } = dependencies;

	return async function unlockUploadLink(input: UnlockUploadLinkInput): Promise<PublicUploadLinkView> {
		const link = await findUploadLinkTakingFiles(uploadLinks, input.token);

		await checkLinkPassword(passwords, link.passwordHash, input.password);

		return { folderName: link.folder.name, requiresPassword: requiresPassword(link), filesLeft: link.filesLeft, expiresAt: link.expiresAt };
	};
}
