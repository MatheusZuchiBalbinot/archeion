import { NotFoundError, SharePasswordInvalidError } from '../../domain/errors';
import type { StoredFile } from '../../domain/nodes/node';
import type { NodeEventLog } from '../activity/nodeEventLog';
import type { DownloadUrlSigner, SignedDownload } from '../files/downloadUrlSigner';
import { DOWNLOAD_URL_TTL_SECONDS } from '../files/getDownloadUrl';
import { hashToken } from '../secureTokens';
import type { PasswordHasher } from './passwordHasher';
import type { ShareLinkRepository } from './shareLinkRepository';

export type GrantShareAccessDependencies = {
	readonly shares: ShareLinkRepository;
	readonly passwords: PasswordHasher;
	readonly signer: DownloadUrlSigner;
	readonly events: NodeEventLog;
};

export type ShareAccessInput = {
	readonly token: string;
	readonly password: string | null;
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
 * access left cannot both get it. Each access goes into the file's history, for its owner. A wrong
 * password says so; anything else is the same 404.
 */
export function buildGrantShareAccess(dependencies: GrantShareAccessDependencies): GrantShareAccess {
	const { shares, passwords, signer, events } = dependencies;

	return async function grantShareAccess(input: ShareAccessInput): Promise<GrantedAccess> {
		const link = await shares.findSharedLink(hashToken(input.token));

		if (link === null) {
			throw new NotFoundError('Share link not found');
		}

		if (link.passwordHash !== null) {
			const isRight = input.password !== null && (await passwords.verify(link.passwordHash, input.password));

			if (!isRight) {
				throw new SharePasswordInvalidError('The password is not right');
			}
		}

		if (!(await shares.recordAccess(link.id))) {
			throw new NotFoundError('Share link not found');
		}

		await events.record({ kind: 'link_opened', ownerId: link.file.ownerId, nodeId: link.file.id });

		return { file: link.file, download: await signer.sign(link.file, DOWNLOAD_URL_TTL_SECONDS) };
	};
}
