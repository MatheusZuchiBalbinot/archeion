import type { UserId } from '@archeion/shared';

import type { ActiveAlbum, ActiveFolderLink, ActiveLinkReads, ActiveShare, ActiveUploadLink } from './activeLinkReads';

export type ActiveLinkList = {
	readonly shares: ReadonlyArray<ActiveShare>;
	readonly uploadLinks: ReadonlyArray<ActiveUploadLink>;
	readonly albums: ReadonlyArray<ActiveAlbum>;
	readonly folderLinks: ReadonlyArray<ActiveFolderLink>;
};

export type ListActiveLinks = (ownerId: UserId) => Promise<ActiveLinkList>;

/**
 * To end or extend them without going file by file. Short lists: the limits on active links per item and on items keep
 * them so.
 */
export function buildListActiveLinks(reads: ActiveLinkReads): ListActiveLinks {
	return async function listActiveLinks(ownerId: UserId): Promise<ActiveLinkList> {
		const lists = [
			reads.listShares(ownerId),
			reads.listUploadLinks(ownerId),
			reads.listAlbums(ownerId),
			reads.listFolderLinks(ownerId),
		] as const;
		const [shares, uploadLinks, albums, folderLinks] = await Promise.all(lists);

		return { shares, uploadLinks, albums, folderLinks };
	};
}
