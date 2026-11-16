import { findPublicLink, requiresPassword } from '../links/publicLink';
import type { FolderLinkRepository } from './folderLinkRepository';

export type FolderLinkDescription = {
	readonly name: string;
	readonly requiresPassword: boolean;
};

export type DescribeFolderLink = (token: string) => Promise<FolderLinkDescription>;

/**
 * What the page of a shared folder shows before it opens. Nothing changes here (it answers a GET):
 * looking inside is `browseFolderLink`.
 */
export function buildDescribeFolderLink(folderLinks: FolderLinkRepository): DescribeFolderLink {
	return async function describeFolderLink(token: string): Promise<FolderLinkDescription> {
		const shared = await findPublicLink((tokenHash) => folderLinks.findShared(tokenHash), token);

		return { name: shared.folder.name, requiresPassword: requiresPassword(shared) };
	};
}
