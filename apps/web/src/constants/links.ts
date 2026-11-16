import type { AlbumLinkId, FolderLinkId, ShareLinkId, UploadLinkId } from '@archeion/shared';

export const PUBLIC_LINK_KIND = { share: 'share', uploadLink: 'uploadLink', album: 'album', folderLink: 'folderLink' } as const;

// One working public link of any kind, by its id: what revoking it from the shared page needs.
export type PublicLinkRef =
	| { readonly kind: typeof PUBLIC_LINK_KIND.share; readonly id: ShareLinkId }
	| { readonly kind: typeof PUBLIC_LINK_KIND.uploadLink; readonly id: UploadLinkId }
	| { readonly kind: typeof PUBLIC_LINK_KIND.album; readonly id: AlbumLinkId }
	| { readonly kind: typeof PUBLIC_LINK_KIND.folderLink; readonly id: FolderLinkId };

// What "Extend" gives a file's link: a week from now, the same address.
export const SHARE_LINK_EXTENSION_SECONDS = 7 * 24 * 60 * 60;
