import { findPublicLink, requiresPassword } from '../links/publicLink';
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
		const album = await findPublicLink((tokenHash) => albumLinks.findShared(tokenHash), token);

		return { name: album.name, requiresPassword: requiresPassword(album) };
	};
}
