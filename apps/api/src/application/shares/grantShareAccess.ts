import { NotFoundError } from '../../domain/errors';
import type { StoredFile } from '../../domain/nodes/node';
import { DOWNLOAD_URL_TTL_SECONDS, type DownloadUrlSigner, type SignedDownload } from '../files/downloadUrlSigner';
import type { PasswordHasher } from '../links/passwordHasher';
import { checkLinkPassword } from '../links/publicLink';
import { hashToken } from '../secureTokens';
import { ACCESS_QUIET_MS, type NodeEventLog } from '../shared/nodeEventLog';
import type { ShareLinkRepository } from './shareLinkRepository';
import { recentVisitOf } from './shareVisit';

export type GrantShareAccessDependencies = {
	readonly shares: ShareLinkRepository;
	readonly passwords: PasswordHasher;
	readonly signer: DownloadUrlSigner;
	readonly events: NodeEventLog;
};

export type ShareAccessInput = {
	readonly token: string;
	readonly password: string | null;
	// The browser's visit cookie: the one it had, or a new one the route hands it with the answer.
	readonly visitId: string;
};

export type GrantedAccess = {
	readonly file: StoredFile;
	readonly download: SignedDownload;
};

export type GrantShareAccess = (input: ShareAccessInput) => Promise<GrantedAccess>;

/**
 * Hands out a shared file: checks the password when the link has one, counts the access and signs
 * a download link of a few minutes, which the page previews and downloads from. The count and the
 * check of the limit are one statement (`recordAccess`), so two people opening a link with one
 * access left cannot both get it. One browser takes one access for a while: opening again (a
 * reload, a lost answer, a download link that ran out) is free. Each access goes into the file's
 * history, for its owner. A wrong password says so; anything else is the same 404.
 */
export function buildGrantShareAccess(dependencies: GrantShareAccessDependencies): GrantShareAccess {
	const { shares, passwords, signer, events } = dependencies;

	return async function grantShareAccess(input: ShareAccessInput): Promise<GrantedAccess> {
		const visit = recentVisitOf(input.visitId);
		const link = await shares.findSharedLink(hashToken(input.token), visit);

		if (link === null) {
			throw new NotFoundError('Share link not found');
		}

		await checkLinkPassword(passwords, link.passwordHash, input.password);

		const isCounted = await shares.recordAccess(link.id, visit);

		if (!isCounted) {
			throw new NotFoundError('Share link not found');
		}

		// The history keeps one line per stretch of time.
		await events.recordAccess({ kind: 'link_opened', ownerId: link.file.ownerId, nodeId: link.file.id, quietMs: ACCESS_QUIET_MS });

		return { file: link.file, download: await signer.sign(link.file, DOWNLOAD_URL_TTL_SECONDS) };
	};
}
