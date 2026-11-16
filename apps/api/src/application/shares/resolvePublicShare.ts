import type { StoredFile } from '../../domain/nodes/node';
import { findPublicLink, requiresPassword } from '../links/publicLink';
import type { ShareLinkRepository } from './shareLinkRepository';
import { recentVisitOf } from './shareVisit';

export type ResolvePublicShareDependencies = {
	readonly shares: ShareLinkRepository;
};

export type ResolvedShare = {
	readonly file: StoredFile;
	readonly requiresPassword: boolean;
};

export type ResolvePublicShareInput = {
	readonly token: string;
	// The browser's visit cookie, when it has one.
	readonly visitId: string | null;
};

export type ResolvePublicShare = (input: ResolvePublicShareInput) => Promise<ResolvedShare>;

/**
 * What anyone holding a token sees before opening the file: what it is, and whether it asks for a
 * password. Nothing changes here (it answers a GET); handing out the file is `grantShareAccess`.
 * Expired, revoked, used up, trashed or unknown all answer the same NotFoundError, so a token
 * tells nothing about why it does not work.
 */
export function buildResolvePublicShare(dependencies: ResolvePublicShareDependencies): ResolvePublicShare {
	const { shares } = dependencies;

	return async function resolvePublicShare(input: ResolvePublicShareInput): Promise<ResolvedShare> {
		const visit = input.visitId === null ? null : recentVisitOf(input.visitId);
		const link = await findPublicLink((tokenHash) => shares.findSharedLink(tokenHash, visit), input.token);

		return { file: link.file, requiresPassword: requiresPassword(link) };
	};
}
