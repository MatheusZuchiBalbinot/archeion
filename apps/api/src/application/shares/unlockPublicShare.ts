import type { StoredFile } from '../../domain/nodes/node';
import { openPublicLink } from '../links/publicLink';
import type { PasswordHasher } from '../shared/passwordHasher';
import type { SharedLink, ShareLinkRepository } from './shareLinkRepository';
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
		const find = (tokenHash: string): Promise<SharedLink | null> => shares.findSharedLink(tokenHash, visit);
		const link = await openPublicLink({ find, passwords, token: input.token, password: input.password });

		return link.file;
	};
}
