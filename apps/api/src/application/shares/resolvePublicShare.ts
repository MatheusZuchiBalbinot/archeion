import { NotFoundError } from '../../domain/errors';
import type { StoredFile } from '../../domain/nodes/node';
import type { DownloadUrlSigner, SignedDownload } from '../files/downloadUrlSigner';
import { DOWNLOAD_URL_TTL_SECONDS } from '../files/getDownloadUrl';
import { hashToken } from '../secureTokens';
import type { ShareLinkRepository } from './shareLinkRepository';

export type ResolvePublicShareDependencies = {
	readonly shares: ShareLinkRepository;
	readonly signer: DownloadUrlSigner;
};

export type ResolvedShare = {
	readonly file: StoredFile;
	readonly download: SignedDownload;
};

export type ResolvePublicShare = (token: string) => Promise<ResolvedShare>;

/**
 * What anyone holding a token gets: the file and a download link of a few minutes. Expired,
 * revoked, trashed or unknown all answer the same NotFoundError, so a token tells nothing about
 * why it does not work.
 */
export function buildResolvePublicShare(dependencies: ResolvePublicShareDependencies): ResolvePublicShare {
	const { shares, signer } = dependencies;

	return async function resolvePublicShare(token: string): Promise<ResolvedShare> {
		const file = await shares.findSharedFile(hashToken(token));

		if (file === null) {
			throw new NotFoundError('Share link not found');
		}

		return { file, download: await signer.sign(file, DOWNLOAD_URL_TTL_SECONDS) };
	};
}
