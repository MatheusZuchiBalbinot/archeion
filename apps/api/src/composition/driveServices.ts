import { buildListDriveActivity } from '../application/activity/listDriveActivity';
import { buildListNodeActivity } from '../application/activity/listNodeActivity';
import { buildRecordFileAccess } from '../application/activity/recordFileAccess';
import { buildListDocuments } from '../application/documents/listDocuments';
import { buildSummarizeDocuments } from '../application/documents/summarizeDocuments';
import { buildCreateFolder } from '../application/folders/createFolder';
import { buildGetFolderPath } from '../application/folders/getFolderPath';
import { buildListFolderChildren } from '../application/folders/listFolderChildren';
import { buildMoveNodes } from '../application/nodes/moveNodes';
import { buildSetFolderColor } from '../application/nodes/setFolderColor';
import { buildSetManyStarred } from '../application/nodes/setManyStarred';
import { buildSetStarred } from '../application/nodes/setStarred';
import { buildUpdateNode } from '../application/nodes/updateNode';
import { buildManageNotes } from '../application/notes/manageNotes';
import { buildListNotifications, type ListNotifications } from '../application/notifications/listNotifications';
import { buildCountViewTypes } from '../application/views/countViewTypes';
import { buildGetNodeDetails } from '../application/views/getNodeDetails';
import { buildGetStorageInsights } from '../application/views/getStorageInsights';
import { buildListPhotos } from '../application/views/listPhotos';
import { buildListRecent } from '../application/views/listRecent';
import { buildListShared } from '../application/views/listShared';
import { buildListStarred } from '../application/views/listStarred';
import { buildSearchDrive } from '../application/views/searchDrive';
import { buildSearchDriveContents } from '../application/views/searchDriveContents';
import { buildSearchFileContents, type SearchFileContents } from '../application/views/searchFileContents';
import { buildSearchNodes, type SearchNodes } from '../application/views/searchNodes';
import { buildSearchSimilarNames } from '../application/views/searchSimilarNames';
import { buildSummarizeShared } from '../application/views/summarizeShared';
import type { AppServices } from '../interfaces/http/appServices';
import type { Adapters, Repositories } from './repositories';

// The searches themselves, for the assistant's tools: the pages search through `searchDrive` and
// `searchDriveContents`, which also count the search. The notices too: only the assistant reads them.
export type DriveSearches = {
	readonly searchNodes: SearchNodes;
	readonly searchFileContents: SearchFileContents;
	readonly listNotifications: ListNotifications;
};

// Folders and items, what is said about them (notes, activity, notices), and the views over the drive.
export type DriveServices = DriveSearches &
	Pick<
		AppServices,
		| 'createFolder'
		| 'listFolderChildren'
		| 'getFolderPath'
		| 'updateNode'
		| 'moveNodes'
		| 'setStarred'
		| 'setManyStarred'
		| 'setFolderColor'
		| 'getNodeDetails'
		| 'manageNotes'
		| 'listNodeActivity'
		| 'recordFileAccess'
		| 'listDriveActivity'
		| 'listStarred'
		| 'listRecent'
		| 'listShared'
		| 'countViewTypes'
		| 'summarizeShared'
		| 'listPhotos'
		| 'listDocuments'
		| 'summarizeDocuments'
		| 'searchDrive'
		| 'searchSimilarNames'
		| 'searchDriveContents'
		| 'getStorageInsights'
	>;

export function buildDriveServices(repositories: Repositories, adapters: Pick<Adapters, 'productEvents' | 'clock' | 'signer'>): DriveServices {
	const { nodes, events, views } = repositories;
	const { productEvents, clock, signer } = adapters;
	const searchNodes = buildSearchNodes(views);
	const searchFileContents = buildSearchFileContents(views);

	return {
		createFolder: buildCreateFolder({ nodes, events }),
		listFolderChildren: buildListFolderChildren(nodes),
		getFolderPath: buildGetFolderPath(nodes),
		updateNode: buildUpdateNode({ nodes, events }),
		moveNodes: buildMoveNodes({ nodes, events }),
		setStarred: buildSetStarred(nodes),
		setManyStarred: buildSetManyStarred(nodes),
		setFolderColor: buildSetFolderColor(nodes),
		getNodeDetails: buildGetNodeDetails({ summaries: repositories.nodeSummaries }),
		manageNotes: buildManageNotes(repositories.notes),
		listNodeActivity: buildListNodeActivity({ nodes, events }),
		recordFileAccess: buildRecordFileAccess({ nodes, events, productEvents }),
		listDriveActivity: buildListDriveActivity(repositories.activityReads),
		listNotifications: buildListNotifications({ views: repositories.notificationReads, clock }),
		listStarred: buildListStarred(views),
		listRecent: buildListRecent(views),
		listShared: buildListShared(views),
		countViewTypes: buildCountViewTypes(views),
		summarizeShared: buildSummarizeShared({ views, clock }),
		listPhotos: buildListPhotos({ views, signer }),
		listDocuments: buildListDocuments({ views: repositories.documentReads, clock }),
		summarizeDocuments: buildSummarizeDocuments({ views: repositories.documentReads, clock }),
		searchNodes,
		searchDrive: buildSearchDrive({ searchNodes, productEvents }),
		searchSimilarNames: buildSearchSimilarNames(views),
		searchFileContents,
		searchDriveContents: buildSearchDriveContents({ searchFileContents, productEvents }),
		getStorageInsights: buildGetStorageInsights({ views: repositories.storageReads, clock }),
	};
}
