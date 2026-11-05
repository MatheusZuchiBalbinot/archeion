import { NotFoundError } from '../../domain/errors';
import { hashToken } from '../secureTokens';
import type { OpenUploadLink, UploadLinkRepository } from './uploadLinkRepository';

// Any link that does not work (expired, revoked, made up, its folder in the trash) is the same 404.
export async function findOpenUploadLink(uploadLinks: UploadLinkRepository, token: string): Promise<OpenUploadLink> {
	const link = await uploadLinks.findOpen(hashToken(token));

	if (link === null) {
		throw new NotFoundError('Upload link not found');
	}

	return link;
}

// A link with no files left reads as gone, like an expired one.
export async function findUploadLinkTakingFiles(uploadLinks: UploadLinkRepository, token: string): Promise<OpenUploadLink> {
	const link = await findOpenUploadLink(uploadLinks, token);

	if (link.filesLeft === 0) {
		throw new NotFoundError('Upload link not found');
	}

	return link;
}
