import type pg from 'pg';

import { buildDeleteAccount } from './application/account/deleteAccount';
import { buildEndSession } from './application/account/endSession';
import { buildGetUsage } from './application/account/getUsage';
import { buildListSecurityEvents } from './application/account/listSecurityEvents';
import { buildListSessions } from './application/account/listSessions';
import { buildStartWithSamples } from './application/account/startWithSamples';
import { buildListDriveActivity } from './application/activity/listDriveActivity';
import { buildListNodeActivity } from './application/activity/listNodeActivity';
import { buildPurgeOldEvents, type PurgeOldEvents } from './application/activity/purgeOldEvents';
import { buildRecordFileAccess } from './application/activity/recordFileAccess';
import type { AssistantModel } from './application/ai/assistantModel';
import { buildDescribeAlbum } from './application/albums/describeAlbum';
import { buildManageAlbumLinks } from './application/albums/manageAlbumLinks';
import { buildOpenAlbum } from './application/albums/openAlbum';
import { buildReadKeptSummary } from './application/assistant/readKeptSummary';
import { buildRespondToAssistant } from './application/assistant/respondToAssistant';
import { buildSummarizeNode } from './application/assistant/summarizeNode';
import type { AssistantReads } from './application/assistant/toolContext';
import { buildAuthenticateSession } from './application/auth/authenticateSession';
import { buildCompleteSignIn } from './application/auth/completeSignIn';
import type { IdentityProvider } from './application/auth/identityProvider';
import { buildSignOut, buildSignOutEverywhere } from './application/auth/signOut';
import { buildCollectFolder } from './application/collections/collectFolder';
import { buildListCollectionItems } from './application/collections/listCollectionItems';
import { buildManageCollectionItems } from './application/collections/manageCollectionItems';
import { buildManageCollections } from './application/collections/manageCollections';
import { buildIndexUnreadContents, type IndexUnreadContents } from './application/contents/indexUnreadContents';
import { buildListDocuments } from './application/documents/listDocuments';
import { buildReadDocumentBatch } from './application/documents/readDocumentBatch';
import { buildReadFileFields } from './application/documents/readFileFields';
import { buildCompleteUpload } from './application/files/completeUpload';
import type { DownloadUrlSigner } from './application/files/downloadUrlSigner';
import type { FileStorage } from './application/files/fileStorage';
import { buildGetDownloadUrl } from './application/files/getDownloadUrl';
import { buildStartUpload } from './application/files/startUpload';
import { buildCreateFolder } from './application/folders/createFolder';
import { buildGetFolderPath } from './application/folders/getFolderPath';
import { buildListFolderChildren } from './application/folders/listFolderChildren';
import { buildSetFolderColor } from './application/nodes/setFolderColor';
import { buildSetStarred } from './application/nodes/setStarred';
import { buildUpdateNode } from './application/nodes/updateNode';
import { buildManageNotes } from './application/notes/manageNotes';
import { buildListNotifications } from './application/notifications/listNotifications';
import { buildMarkNotificationsSeen } from './application/notifications/markNotificationsSeen';
import { buildRewindFolder } from './application/rewind/rewindFolder';
import { buildManageRules } from './application/rules/manageRules';
import { buildOrganizeUpload } from './application/rules/organizeUpload';
import type { ProductEvents } from './application/shared/productEvents';
import { buildCreateShareLink } from './application/shares/createShareLink';
import { buildGrantShareAccess } from './application/shares/grantShareAccess';
import { buildListShareLinks } from './application/shares/listShareLinks';
import { buildResolvePublicShare } from './application/shares/resolvePublicShare';
import { buildRevokeShareLink } from './application/shares/revokeShareLink';
import { buildDeleteFromTrash } from './application/trash/deleteFromTrash';
import { buildEmptyTrash } from './application/trash/emptyTrash';
import { buildListTrash } from './application/trash/listTrash';
import { buildMoveToTrash } from './application/trash/moveToTrash';
import { buildPurgeExpiredTrash, type PurgeExpiredTrash } from './application/trash/purgeExpiredTrash';
import { buildPurgeObjectDeletions, type PurgeObjectDeletions } from './application/trash/purgeObjectDeletions';
import { buildRestoreFromTrash } from './application/trash/restoreFromTrash';
import { buildCompleteLinkUpload } from './application/uploadLinks/completeLinkUpload';
import { buildCreateUploadLink } from './application/uploadLinks/createUploadLink';
import { buildListUploadLinks, buildRevokeUploadLink } from './application/uploadLinks/manageUploadLinks';
import { buildResolveUploadLink } from './application/uploadLinks/resolveUploadLink';
import { buildStartLinkUpload } from './application/uploadLinks/startLinkUpload';
import { buildDeleteFileVersion } from './application/versions/deleteFileVersion';
import { buildGetVersionDownloadUrl } from './application/versions/getVersionDownloadUrl';
import { buildListFileVersions } from './application/versions/listFileVersions';
import { buildRestoreFileVersion } from './application/versions/restoreFileVersion';
import { buildGetNodeDetails } from './application/views/getNodeDetails';
import { buildGetStorageInsights } from './application/views/getStorageInsights';
import { buildListPhotos } from './application/views/listPhotos';
import { buildListRecent } from './application/views/listRecent';
import { buildListShared } from './application/views/listShared';
import { buildListStarred } from './application/views/listStarred';
import { buildSearchFileContents } from './application/views/searchFileContents';
import { buildSearchNodes } from './application/views/searchNodes';
import { buildSearchSimilarNames } from './application/views/searchSimilarNames';
import { buildSummarizeShared } from './application/views/summarizeShared';
import { createFetchingContentReader } from './infrastructure/contents/fetchingContentReader';
import { createUsageReader } from './infrastructure/database/accountUsage';
import { createDatabase, isDatabaseReachable } from './infrastructure/database/database';
import { createAccountEraser } from './infrastructure/database/drizzleAccountEraser';
import { createAccountRepository } from './infrastructure/database/drizzleAccountRepository';
import { createActivityReads } from './infrastructure/database/drizzleActivityReads';
import { createAiUsage } from './infrastructure/database/drizzleAiUsage';
import { createAlbumCatalog } from './infrastructure/database/drizzleAlbumCatalog';
import { createAlbumLinkRepository, createAlbumOpeningPurge } from './infrastructure/database/drizzleAlbumLinkRepository';
import { createAuditLog } from './infrastructure/database/drizzleAuditLog';
import { createCollectionReads } from './infrastructure/database/drizzleCollectionReads';
import { createCollectionRepository } from './infrastructure/database/drizzleCollectionRepository';
import { createDocumentReads } from './infrastructure/database/drizzleDocumentReads';
import { createDriveViews } from './infrastructure/database/drizzleDriveViews';
import { createFileContentRepository } from './infrastructure/database/drizzleFileContentRepository';
import { createFileFieldsRepository } from './infrastructure/database/drizzleFileFieldsRepository';
import { createFileVersionRepository } from './infrastructure/database/drizzleFileVersionRepository';
import { createNodeEventLog } from './infrastructure/database/drizzleNodeEventLog';
import { createNodeRepository } from './infrastructure/database/drizzleNodeRepository';
import { createDrizzleNodeSummaries } from './infrastructure/database/drizzleNodeSummaries';
import { createNoteRepository } from './infrastructure/database/drizzleNoteRepository';
import { createNotificationReads } from './infrastructure/database/drizzleNotificationReads';
import { createNotificationState } from './infrastructure/database/drizzleNotificationState';
import { createObjectDeletionQueue } from './infrastructure/database/drizzleObjectDeletionQueue';
import { createRewindReader } from './infrastructure/database/drizzleRewindReader';
import { createRuleRepository } from './infrastructure/database/drizzleRuleRepository';
import { createSessionRepository } from './infrastructure/database/drizzleSessionRepository';
import { createShareLinkRepository } from './infrastructure/database/drizzleShareLinkRepository';
import { createStorageReads } from './infrastructure/database/drizzleStorageReads';
import { createSummaryCache } from './infrastructure/database/drizzleSummaryCache';
import { createTrashRepository } from './infrastructure/database/drizzleTrashRepository';
import { createUploadLinkRepository } from './infrastructure/database/drizzleUploadLinkRepository';
import { createUploadRepository } from './infrastructure/database/drizzleUploadRepository';
import { createArgon2PasswordHasher } from './infrastructure/security/argon2PasswordHasher';
import { createSampleDrive } from './infrastructure/seed/sampleDrive';
import type { AppServices } from './interfaces/http/appServices';

export type ServiceDependencies = {
	readonly pool: pg.Pool;
	readonly identityProvider: IdentityProvider;
	readonly storage: FileStorage;
	readonly signer: DownloadUrlSigner;
	readonly assistantModel: AssistantModel;
	readonly productEvents: ProductEvents;
};

export type StartupTaskDependencies = Pick<ServiceDependencies, 'pool' | 'storage'> & {
	// How the indexer reaches a file's bytes: its own signer, never the one behind public downloads,
	// so its reads never go out through the download distribution nor count as downloads.
	readonly contentSigner: DownloadUrlSigner;
};

// The background work the worker runs: the cleanup when it starts and once a day, and the content
// indexer in rounds.
export type StartupTasks = {
	readonly purgeObjectDeletions: PurgeObjectDeletions;
	readonly purgeExpiredTrash: PurgeExpiredTrash;
	readonly purgeOldEvents: PurgeOldEvents;
	// Run on a timer: reads the content of files not read yet, for the search and the assistant.
	readonly indexUnreadContents: IndexUnreadContents;
};

/**
 * Wires the use cases to their real adapters. The tests call it too, with a fake identity provider
 * and the storage container of the test run.
 */
export function buildAppServices(dependencies: ServiceDependencies): AppServices {
	const { pool, identityProvider, storage, signer, assistantModel, productEvents } = dependencies;
	const database = createDatabase(pool);
	const sessions = createSessionRepository(database);
	const auditLog = createAuditLog(database);
	const nodes = createNodeRepository(database);
	const views = createDriveViews(database);
	const collectionReads = createCollectionReads(database);
	const versions = createFileVersionRepository(database);
	const events = createNodeEventLog(database);
	const uploads = createUploadRepository(database);
	const trash = createTrashRepository(database);
	const shares = createShareLinkRepository(database);
	const passwords = createArgon2PasswordHasher();
	const deletionQueue = createObjectDeletionQueue(database);
	const uploadLinks = createUploadLinkRepository(database);
	const rules = createRuleRepository(database);
	const notificationState = createNotificationState(database);
	const collections = createCollectionRepository(database);
	const albumLinks = createAlbumLinkRepository(database);
	const startUpload = buildStartUpload({ uploads, storage });
	const completeUpload = buildCompleteUpload({ uploads, storage, events, organize: buildOrganizeUpload({ rules, nodes, events }), productEvents });
	const signOutDependencies = { sessions, auditLog };
	const signInDependencies = { accounts: createAccountRepository(database), sessions, auditLog };

	const services: Omit<
		AppServices,
		'startWithSamples' | 'respondToAssistant' | 'summarizeNode' | 'readKeptSummary' | 'readFileFields' | 'readDocumentBatch' | 'rewindFolder'
	> = {
		checkDatabase: () => isDatabaseReachable(pool),
		identityProvider,
		completeSignIn: buildCompleteSignIn(signInDependencies),
		authenticateSession: buildAuthenticateSession(sessions),
		signOut: buildSignOut(signOutDependencies),
		signOutEverywhere: buildSignOutEverywhere(signOutDependencies),
		getUsage: buildGetUsage(createUsageReader(database)),
		isAssistantAvailable: assistantModel.isAvailable,
		productEvents,
		listSessions: buildListSessions(sessions),
		endSession: buildEndSession({ sessions, auditLog }),
		listSecurityEvents: buildListSecurityEvents(auditLog),
		deleteAccount: buildDeleteAccount({ accounts: createAccountEraser(database), deletionQueue, storage, auditLog }),
		createFolder: buildCreateFolder({ nodes, events }),
		listFolderChildren: buildListFolderChildren(nodes),
		getFolderPath: buildGetFolderPath(nodes),
		updateNode: buildUpdateNode({ nodes, events }),
		listNodeActivity: buildListNodeActivity({ nodes, events }),
		recordFileAccess: buildRecordFileAccess({ nodes, events, productEvents }),
		listNotifications: buildListNotifications({ views: createNotificationReads(database), state: notificationState }),
		markNotificationsSeen: buildMarkNotificationsSeen(notificationState),
		manageCollections: buildManageCollections({ collections, auditLog }),
		manageCollectionItems: buildManageCollectionItems(collections),
		collectFolder: buildCollectFolder(collections),
		manageNotes: buildManageNotes(createNoteRepository(database)),
		listCollectionItems: buildListCollectionItems({ collections, views: collectionReads }),
		manageAlbumLinks: buildManageAlbumLinks({ albumLinks, passwords, auditLog }),
		describeAlbum: buildDescribeAlbum(albumLinks),
		openAlbum: buildOpenAlbum({ albumLinks, catalog: createAlbumCatalog(database), passwords, signer }),
		listDocuments: buildListDocuments(createDocumentReads(database)),
		getNodeDetails: buildGetNodeDetails({ summaries: createDrizzleNodeSummaries(database) }),
		setStarred: buildSetStarred(nodes),
		setFolderColor: buildSetFolderColor(nodes),
		listStarred: buildListStarred(views),
		listRecent: buildListRecent(views),
		listShared: buildListShared(views),
		summarizeShared: buildSummarizeShared(views),
		searchSimilarNames: buildSearchSimilarNames(views),
		searchNodes: buildSearchNodes(views),
		getStorageInsights: buildGetStorageInsights(createStorageReads(database)),
		listDriveActivity: buildListDriveActivity(createActivityReads(database)),
		searchFileContents: buildSearchFileContents(views),
		listPhotos: buildListPhotos(views),
		listFileVersions: buildListFileVersions(versions),
		getVersionDownloadUrl: buildGetVersionDownloadUrl({ versions, signer }),
		restoreFileVersion: buildRestoreFileVersion({ versions, events }),
		deleteFileVersion: buildDeleteFileVersion({ versions, deletionQueue, storage }),
		startUpload,
		completeUpload,
		createUploadLink: buildCreateUploadLink({ uploadLinks, auditLog, passwords }),
		listUploadLinks: buildListUploadLinks({ nodes, uploadLinks }),
		revokeUploadLink: buildRevokeUploadLink({ uploadLinks, auditLog }),
		resolveUploadLink: buildResolveUploadLink(uploadLinks),
		startLinkUpload: buildStartLinkUpload({ uploadLinks, passwords, uploads, startUpload }),
		completeLinkUpload: buildCompleteLinkUpload({ uploadLinks, uploads, completeUpload }),
		manageRules: buildManageRules(rules),
		getDownloadUrl: buildGetDownloadUrl({ nodes, signer }),
		moveToTrash: buildMoveToTrash({ trash, events, auditLog }),
		listTrash: buildListTrash(trash),
		restoreFromTrash: buildRestoreFromTrash({ trash, events, auditLog }),
		emptyTrash: buildEmptyTrash({ trash, deletionQueue, storage, auditLog }),
		deleteFromTrash: buildDeleteFromTrash({ trash, deletionQueue, storage, auditLog }),
		createShareLink: buildCreateShareLink({ shares, auditLog, events, passwords, productEvents }),
		listShareLinks: buildListShareLinks({ nodes, shares }),
		revokeShareLink: buildRevokeShareLink({ shares, auditLog, events }),
		resolvePublicShare: buildResolvePublicShare({ shares }),
		grantShareAccess: buildGrantShareAccess({ shares, passwords, signer, events }),
	};
	const contents = createFileContentRepository(database);
	const rewindFolder = buildRewindFolder({
		nodes,
		reader: createRewindReader(database),
		restoreFileVersion: services.restoreFileVersion,
		restoreFromTrash: services.restoreFromTrash,
		moveToTrash: services.moveToTrash,
		events,
	});
	// The assistant reads through the same use cases as the pages, so the same owner filter applies.
	// Named one by one: only reads reach the tools, never a service that changes the drive.
	const assistantReads: AssistantReads = {
		searchNodes: services.searchNodes,
		listFolderChildren: services.listFolderChildren,
		getUsage: services.getUsage,
		getStorageInsights: services.getStorageInsights,
		listDriveActivity: services.listDriveActivity,
		listTrash: services.listTrash,
		searchFileContents: services.searchFileContents,
		manageCollections: { list: services.manageCollections.list.bind(services.manageCollections) },
		listCollectionItems: services.listCollectionItems,
		listDocuments: services.listDocuments,
		listNotifications: services.listNotifications,
		rewindFolder: { plan: rewindFolder.plan.bind(rewindFolder) },
		contents: { findContent: contents.findContent.bind(contents) },
		nodes: {
			findOwnedFolder: nodes.findOwnedFolder.bind(nodes),
			findOwnedFile: nodes.findOwnedFile.bind(nodes),
			findOwnedNodes: nodes.findOwnedNodes.bind(nodes),
			findTakenNames: nodes.findTakenNames.bind(nodes),
			listAncestry: nodes.listAncestry.bind(nodes),
		},
		collectionReads: { findContained: collectionReads.findContained.bind(collectionReads) },
	};
	const metered = { model: assistantModel, usage: createAiUsage(database), productEvents };
	const fileFields = createFileFieldsRepository(database);
	const summaries = createSummaryCache(database);
	const readFileFields = buildReadFileFields({ nodes, contents, fields: fileFields, metered });

	return {
		...services,
		respondToAssistant: buildRespondToAssistant({ metered, reads: assistantReads }),
		summarizeNode: buildSummarizeNode({ nodes, contents, metered, summaries }),
		readKeptSummary: buildReadKeptSummary({ nodes, contents, summaries }),
		startWithSamples: buildStartWithSamples({
			createFolder: services.createFolder,
			moveToTrash: services.moveToTrash,
			samples: createSampleDrive(services),
		}),
		readFileFields,
		readDocumentBatch: buildReadDocumentBatch({ fields: fileFields, readFileFields }),
		rewindFolder,
	};
}

export function buildStartupTasks(dependencies: StartupTaskDependencies): StartupTasks {
	const database = createDatabase(dependencies.pool);
	const deletionQueue = createObjectDeletionQueue(database);
	const purgeDependencies = { deletionQueue, storage: dependencies.storage };

	return {
		purgeObjectDeletions: buildPurgeObjectDeletions(purgeDependencies),
		purgeExpiredTrash: buildPurgeExpiredTrash({ ...purgeDependencies, trash: createTrashRepository(database) }),
		purgeOldEvents: buildPurgeOldEvents(createNodeEventLog(database), createAlbumOpeningPurge(database)),
		indexUnreadContents: buildIndexUnreadContents({
			contents: createFileContentRepository(database),
			reader: createFetchingContentReader(dependencies.contentSigner),
		}),
	};
}
