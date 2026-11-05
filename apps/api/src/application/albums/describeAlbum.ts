import { NotFoundError } from '../../domain/errors';
import { hashToken } from '../secureTokens';
import type { AlbumLinkRepository } from './albumLinkRepository';

export type AlbumDescription = {
	readonly name: string;
	readonly requiresPassword: boolean;
};

export type DescribeAlbum = (token: string) => Promise<AlbumDescription>;

/**
 * What the album's page shows before it opens. Any link that does not work (expired, revoked, made
 * up, of a deleted collection) is the same 404.
 */
export function buildDescribeAlbum(albumLinks: AlbumLinkRepository): DescribeAlbum {
	return async function describeAlbum(token: string): Promise<AlbumDescription> {
		const album = await albumLinks.findShared(hashToken(token));

		if (album === null) {
			throw new NotFoundError('Album not found');
		}

		return { name: album.name, requiresPassword: album.passwordHash !== null };
	};
}
