import { buildListDriveActivity } from '../application/activity/listDriveActivity';
import { buildListNodeActivity } from '../application/activity/listNodeActivity';
import { buildRecordFileAccess } from '../application/activity/recordFileAccess';
import { buildListDocuments } from '../application/documents/listDocuments';
import { buildCreateFolder } from '../application/folders/createFolder';
import { buildGetFolderPath } from '../application/folders/getFolderPath';
import { buildListFolderChildren } from '../application/folders/listFolderChildren';
import { buildMoveNodes } from '../application/nodes/moveNodes';
import { buildSetFolderColor } from '../application/nodes/setFolderColor';
import { buildSetStarred } from '../application/nodes/setStarred';
import { buildUpdateNode } from '../application/nodes/updateNode';
import { buildManageNotes } from '../application/notes/manageNotes';
import { buildListNotifications } from '../application/notifications/listNotifications';
import { buildMarkNotificationsSeen } from '../application/notifications/markNotificationsSeen';
import { buildGetNodeDetails } from '../application/views/getNodeDetails';
import { buildGetStorageInsights } from '../application/views/getStorageInsights';
import { buildListPhotos } from '../application/views/listPhotos';
import { buildListRecent } from '../application/views/listRecent';
import { buildListShared } from '../application/views/listShared';
import { buildListStarred } from '../application/views/listStarred';
import { buildSearchFileContents } from '../application/views/searchFileContents';
import { buildSearchNodes } from '../application/views/searchNodes';
import { buildSearchSimilarNames } from '../application/views/searchSimilarNames';
import { buildSummarizeShared } from '../application/views/summarizeShared';
import type { AppServices } from '../interfaces/http/appServices';
import type { Adapters, Repositories } from './repositories';

// Folders and items, what is said about them (notes, activity, notices), and the views over the drive.
export type DriveServices = Pick<
	AppServices,
	| 'createFolder'
	| 'listFolderChildren'
	| 'getFolderPath'
	| 'updateNode'
	| 'moveNodes'
	| 'setStarred'
	| 'setFolderColor'
	| 'getNodeDetails'
	| 'manageNotes'
	| 'listNodeActivity'
	| 'recordFileAccess'
	| 'listDriveActivity'
	| 'listNotifications'
	| 'markNotificationsSeen'
	| 'listStarred'
	| 'listRecent'
	| 'listShared'
	| 'summarizeShared'
	| 'listPhotos'
	| 'listDocuments'
	| 'searchNodes'
	| 'searchSimilarNames'
	| 'searchFileContents'
	| 'getStorageInsights'
>;

export function buildDriveServices(repositories: Repositories, adapters: Pick<Adapters, 'productEvents'>): DriveServices {
	const { nodes, events, views, notificationState } = repositories;

	return {
		createFolder: buildCreateFolder({ nodes, events }),
		listFolderChildren: buildListFolderChildren(nodes),
		getFolderPath: buildGetFolderPath(nodes),
		updateNode: buildUpdateNode({ nodes, events }),
		moveNodes: buildMoveNodes({ nodes, events }),
		setStarred: buildSetStarred(nodes),
		setFolderColor: buildSetFolderColor(nodes),
		getNodeDetails: buildGetNodeDetails({ summaries: repositories.nodeSummaries }),
		manageNotes: buildManageNotes(repositories.notes),
		listNodeActivity: buildListNodeActivity({ nodes, events }),
		recordFileAccess: buildRecordFileAccess({ nodes, events, productEvents: adapters.productEvents }),
		listDriveActivity: buildListDriveActivity(repositories.activityReads),
		listNotifications: buildListNotifications({ views: repositories.notificationReads, state: notificationState }),
		markNotificationsSeen: buildMarkNotificationsSeen(notificationState),
		listStarred: buildListStarred(views),
		listRecent: buildListRecent(views),
		listShared: buildListShared(views),
		summarizeShared: buildSummarizeShared(views),
		listPhotos: buildListPhotos(views),
		listDocuments: buildListDocuments(repositories.documentReads),
		searchNodes: buildSearchNodes(views),
		searchSimilarNames: buildSearchSimilarNames(views),
		searchFileContents: buildSearchFileContents(views),
		getStorageInsights: buildGetStorageInsights(repositories.storageReads),
	};
}
