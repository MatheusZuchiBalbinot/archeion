import { NotFoundError } from '../../domain/errors';
import type { StoredFile } from '../../domain/nodes/node';
import type { PasswordHasher } from '../links/passwordHasher';
import { checkLinkPassword } from '../links/publicLink';
import { hashToken } from '../secureTokens';
import type { ShareLinkRepository } from './shareLinkRepository';
import { recentVisitOf } from './shareVisit';

export type UnlockPublicShareDependencies = {
	readonly shares: ShareLinkRepository;
	readonly passwords: PasswordHasher;
};

export type UnlockShareInput = {
	readonly token: string;
	readonly password: string | null;
	// The browser's visit cookie, when it has one.
	readonly visitId: string | null;
};

export type UnlockPublicShare = (input: UnlockShareInput) => Promise<StoredFile>;

/**
 * What a link behind a password holds, told only for the right password. Nothing is handed out and
 * nothing counts against the link's limit: opening the file is still `grantShareAccess`.
 */
export function buildUnlockPublicShare(dependencies: UnlockPublicShareDependencies): UnlockPublicShare {
	const { shares, passwords } = dependencies;

	return async function unlockPublicShare(input: UnlockShareInput): Promise<StoredFile> {
		const visit = input.visitId === null ? null : recentVisitOf(input.visitId);
		const link = await shares.findSharedLink(hashToken(input.token), visit);

		if (link === null) {
			throw new NotFoundError('Share link not found');
		}

		await checkLinkPassword(passwords, link.passwordHash, input.password);

		return link.file;
	};
}
