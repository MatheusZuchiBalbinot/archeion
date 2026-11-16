import { NotFoundError } from '../../domain/errors';
import { findPublicLink } from '../links/publicLink';
import type { OpenUploadLink, UploadLinkRepository } from './uploadLinkRepository';

// Any link that does not work (expired, revoked, made up, its folder in the trash) is the same 404.
export function findOpenUploadLink(uploadLinks: UploadLinkRepository, token: string): Promise<OpenUploadLink> {
	return findPublicLink((tokenHash) => uploadLinks.findOpen(tokenHash), token);
}

// A link with no files left reads as gone, like an expired one.
export async function findUploadLinkTakingFiles(uploadLinks: UploadLinkRepository, token: string): Promise<OpenUploadLink> {
	const link = await findOpenUploadLink(uploadLinks, token);

	if (link.filesLeft === 0) {
		throw new NotFoundError('Upload link not found');
	}

	return link;
}
