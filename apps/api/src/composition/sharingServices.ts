import { buildDescribeAlbum } from '../application/albums/describeAlbum';
import { buildManageAlbumLinks } from '../application/albums/manageAlbumLinks';
import { buildOpenAlbum } from '../application/albums/openAlbum';
import { buildCollectFolder } from '../application/collections/collectFolder';
import { buildListCollectionItems } from '../application/collections/listCollectionItems';
import { buildManageCollectionItems } from '../application/collections/manageCollectionItems';
import { buildManageCollections } from '../application/collections/manageCollections';
import { buildCreateShareLink } from '../application/shares/createShareLink';
import { buildGrantShareAccess } from '../application/shares/grantShareAccess';
import { buildListShareLinks } from '../application/shares/listShareLinks';
import { buildResolvePublicShare } from '../application/shares/resolvePublicShare';
import { buildRevokeShareLink } from '../application/shares/revokeShareLink';
import type { AppServices } from '../interfaces/http/appServices';
import type { Adapters, Repositories } from './repositories';

// A file shared by link, and collections shared as albums.
export type SharingServices = Pick<
	AppServices,
	| 'createShareLink'
	| 'listShareLinks'
	| 'revokeShareLink'
	| 'resolvePublicShare'
	| 'grantShareAccess'
	| 'manageCollections'
	| 'manageCollectionItems'
	| 'collectFolder'
	| 'listCollectionItems'
	| 'manageAlbumLinks'
	| 'describeAlbum'
	| 'openAlbum'
>;

export function buildSharingServices(repositories: Repositories, adapters: Adapters): SharingServices {
	const { nodes, shares, events, auditLog, collections, albumLinks } = repositories;
	const { passwords, signer, productEvents } = adapters;

	return {
		createShareLink: buildCreateShareLink({ shares, auditLog, events, passwords, productEvents }),
		listShareLinks: buildListShareLinks({ nodes, shares }),
		revokeShareLink: buildRevokeShareLink({ shares, auditLog, events }),
		resolvePublicShare: buildResolvePublicShare({ shares }),
		grantShareAccess: buildGrantShareAccess({ shares, passwords, signer, events }),
		manageCollections: buildManageCollections({ collections, auditLog }),
		manageCollectionItems: buildManageCollectionItems(collections),
		collectFolder: buildCollectFolder(collections),
		listCollectionItems: buildListCollectionItems({ collections, views: repositories.collectionReads }),
		manageAlbumLinks: buildManageAlbumLinks({ albumLinks, passwords, auditLog }),
		describeAlbum: buildDescribeAlbum(albumLinks),
		openAlbum: buildOpenAlbum({ albumLinks, catalog: repositories.albumCatalog, passwords, signer }),
	};
}
