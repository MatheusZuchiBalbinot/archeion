import { buildDescribeAlbum } from '../application/albums/describeAlbum';
import { buildManageAlbumLinks } from '../application/albums/manageAlbumLinks';
import { buildOpenAlbum } from '../application/albums/openAlbum';
import { buildCollectFolder } from '../application/collections/collectFolder';
import { buildListCollectionItems } from '../application/collections/listCollectionItems';
import { buildManageCollectionItems } from '../application/collections/manageCollectionItems';
import { buildManageCollections } from '../application/collections/manageCollections';
import { buildBrowseFolderLink } from '../application/folderLinks/browseFolderLink';
import { buildDescribeFolderLink } from '../application/folderLinks/describeFolderLink';
import { buildDownloadFromFolderLink } from '../application/folderLinks/downloadFromFolderLink';
import { buildManageFolderLinks } from '../application/folderLinks/manageFolderLinks';
import { buildListFolderChildren } from '../application/folders/listFolderChildren';
import { buildListActiveLinks } from '../application/links/listActiveLinks';
import { buildCreateShareLink } from '../application/shares/createShareLink';
import { buildExtendShareLink } from '../application/shares/extendShareLink';
import { buildGrantShareAccess } from '../application/shares/grantShareAccess';
import { buildListShareLinks } from '../application/shares/listShareLinks';
import { buildResolvePublicShare } from '../application/shares/resolvePublicShare';
import { buildRevokeShareLink } from '../application/shares/revokeShareLink';
import { buildUnlockPublicShare } from '../application/shares/unlockPublicShare';
import type { AppServices } from '../interfaces/http/appServices';
import type { Adapters, Repositories } from './repositories';

// A file shared by link, a folder shared to look through, and collections shared as albums.
export type SharingServices = Pick<
	AppServices,
	| 'createShareLink'
	| 'listShareLinks'
	| 'revokeShareLink'
	| 'extendShareLink'
	| 'listActiveLinks'
	| 'resolvePublicShare'
	| 'grantShareAccess'
	| 'unlockPublicShare'
	| 'manageCollections'
	| 'manageCollectionItems'
	| 'collectFolder'
	| 'listCollectionItems'
	| 'manageAlbumLinks'
	| 'describeAlbum'
	| 'openAlbum'
	| 'manageFolderLinks'
	| 'describeFolderLink'
	| 'browseFolderLink'
	| 'downloadFromFolderLink'
>;

export function buildSharingServices(
	repositories: Repositories,
	adapters: Pick<Adapters, 'passwords' | 'signer' | 'productEvents' | 'clock'>,
): SharingServices {
	const { nodes, shares, events, collections, albumLinks, folderLinks, transact } = repositories;
	const { passwords, signer, productEvents, clock } = adapters;

	return {
		createShareLink: buildCreateShareLink({ transact, events, passwords, productEvents }),
		listShareLinks: buildListShareLinks({ nodes, shares }),
		revokeShareLink: buildRevokeShareLink({ transact, events }),
		extendShareLink: buildExtendShareLink({ transact }),
		listActiveLinks: buildListActiveLinks(repositories.activeLinkReads),
		resolvePublicShare: buildResolvePublicShare({ shares }),
		grantShareAccess: buildGrantShareAccess({ shares, passwords, signer, events }),
		unlockPublicShare: buildUnlockPublicShare({ shares, passwords }),
		manageCollections: buildManageCollections({ collections, transact }),
		manageCollectionItems: buildManageCollectionItems(collections),
		collectFolder: buildCollectFolder(collections),
		listCollectionItems: buildListCollectionItems({ collections, views: repositories.collectionReads }),
		manageAlbumLinks: buildManageAlbumLinks({ albumLinks, transact, passwords }),
		describeAlbum: buildDescribeAlbum(albumLinks),
		openAlbum: buildOpenAlbum({ albumLinks, catalog: repositories.albumCatalog, passwords, signer, clock }),
		manageFolderLinks: buildManageFolderLinks({ nodes, folderLinks, transact, passwords }),
		describeFolderLink: buildDescribeFolderLink(folderLinks),
		browseFolderLink: buildBrowseFolderLink({ folderLinks, passwords, nodes, listFolderChildren: buildListFolderChildren(nodes) }),
		downloadFromFolderLink: buildDownloadFromFolderLink({ folderLinks, passwords, nodes, signer, events }),
	};
}
