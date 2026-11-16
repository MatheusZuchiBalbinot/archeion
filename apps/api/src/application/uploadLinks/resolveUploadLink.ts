import { requiresPassword } from '../links/publicLink';
import { findUploadLinkTakingFiles } from './openUploadLink';
import type { UploadLinkRepository } from './uploadLinkRepository';

export type PublicUploadLinkView = {
	readonly folderName: string;
	readonly requiresPassword: boolean;
	readonly filesLeft: number;
	readonly expiresAt: Date;
};

export type ResolveUploadLink = (token: string) => Promise<PublicUploadLinkView>;

/**
 * What the page of an upload link shows before anything is sent.
 */
export function buildResolveUploadLink(uploadLinks: UploadLinkRepository): ResolveUploadLink {
	return async function resolveUploadLink(token: string): Promise<PublicUploadLinkView> {
		const link = await findUploadLinkTakingFiles(uploadLinks, token);

		return { folderName: link.folder.name, requiresPassword: requiresPassword(link), filesLeft: link.filesLeft, expiresAt: link.expiresAt };
	};
}
