import type {
	AlbumLinkId,
	CollectionId,
	FolderLinkId,
	NodeId,
	ShareLinkId,
	UploadLinkId,
	UserId,
} from '@archeion/shared';

import type { NodeLocation } from '../shared/located';

export type ActiveShare = LinkLife & {
	readonly id: ShareLinkId;
	readonly file: { readonly id: NodeId; readonly name: string };
	readonly accessCount: number;
	readonly maxAccesses: number | null;
};

export type ActiveUploadLink = LinkLife & {
	readonly id: UploadLinkId;
	readonly folder: NodeLocation;
	readonly filesReceived: number;
	readonly maxFiles: number;
};

export type ActiveAlbum = LinkLife & {
	readonly id: AlbumLinkId;
	readonly collection: { readonly id: CollectionId; readonly name: string };
	readonly accessCount: number;
};

export type ActiveFolderLink = LinkLife & {
	readonly id: FolderLinkId;
	readonly folder: NodeLocation;
	readonly accessCount: number;
};

export type ActiveLinkList = {
	readonly shares: ReadonlyArray<ActiveShare>;
	readonly uploadLinks: ReadonlyArray<ActiveUploadLink>;
	readonly albums: ReadonlyArray<ActiveAlbum>;
	readonly folderLinks: ReadonlyArray<ActiveFolderLink>;
};

// Soonest to end first; of items outside the trash.
export interface ActiveLinkReads {
	listShares(ownerId: UserId): Promise<ReadonlyArray<ActiveShare>>;
	listUploadLinks(ownerId: UserId): Promise<ReadonlyArray<ActiveUploadLink>>;
	listAlbums(ownerId: UserId): Promise<ReadonlyArray<ActiveAlbum>>;
	listFolderLinks(ownerId: UserId): Promise<ReadonlyArray<ActiveFolderLink>>;
}

export type ListActiveLinks = (ownerId: UserId) => Promise<ActiveLinkList>;

type LinkLife = {
	readonly expiresAt: Date;
	readonly hasPassword: boolean;
};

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
