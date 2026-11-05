import type { DownloadUrlSigner } from '../application/files/downloadUrlSigner';
import type { FileStorage } from '../application/files/fileStorage';
import type { PasswordHasher } from '../application/links/passwordHasher';
import type { ProductEvents } from '../application/shared/productEvents';
import { createUsageReader } from '../infrastructure/database/accountUsage';
import type { Database } from '../infrastructure/database/database';
import { createAccountEraser } from '../infrastructure/database/drizzleAccountEraser';
import { createAccountRepository } from '../infrastructure/database/drizzleAccountRepository';
import { createActivityReads } from '../infrastructure/database/drizzleActivityReads';
import { createAiUsage } from '../infrastructure/database/drizzleAiUsage';
import { createAlbumCatalog } from '../infrastructure/database/drizzleAlbumCatalog';
import { createAlbumLinkRepository, createAlbumOpeningPurge } from '../infrastructure/database/drizzleAlbumLinkRepository';
import { createAuditLog } from '../infrastructure/database/drizzleAuditLog';
import { createCollectionReads } from '../infrastructure/database/drizzleCollectionReads';
import { createCollectionRepository } from '../infrastructure/database/drizzleCollectionRepository';
import { createDocumentReads } from '../infrastructure/database/drizzleDocumentReads';
import { createDriveViews } from '../infrastructure/database/drizzleDriveViews';
import { createFileContentRepository } from '../infrastructure/database/drizzleFileContentRepository';
import { createFileFieldsRepository } from '../infrastructure/database/drizzleFileFieldsRepository';
import { createFileVersionRepository } from '../infrastructure/database/drizzleFileVersionRepository';
import { createNodeEventLog } from '../infrastructure/database/drizzleNodeEventLog';
import { createNodeRepository } from '../infrastructure/database/drizzleNodeRepository';
import { createNodeSummaries } from '../infrastructure/database/drizzleNodeSummaries';
import { createNoteRepository } from '../infrastructure/database/drizzleNoteRepository';
import { createNotificationReads } from '../infrastructure/database/drizzleNotificationReads';
import { createNotificationState } from '../infrastructure/database/drizzleNotificationState';
import { createObjectDeletionQueue } from '../infrastructure/database/drizzleObjectDeletionQueue';
import { createRewindReader } from '../infrastructure/database/drizzleRewindReader';
import { createRuleRepository } from '../infrastructure/database/drizzleRuleRepository';
import { createSessionRepository } from '../infrastructure/database/drizzleSessionRepository';
import { createShareLinkRepository } from '../infrastructure/database/drizzleShareLinkRepository';
import { createStorageReads } from '../infrastructure/database/drizzleStorageReads';
import { createSummaryCache } from '../infrastructure/database/drizzleSummaryCache';
import { createTrashRepository } from '../infrastructure/database/drizzleTrashRepository';
import { createUploadLinkRepository } from '../infrastructure/database/drizzleUploadLinkRepository';
import { createUploadRepository } from '../infrastructure/database/drizzleUploadRepository';

// Every adapter over the database, made once per process. Each is the port its factory returns.
export type Repositories = {
	readonly accounts: ReturnType<typeof createAccountRepository>;
	readonly accountEraser: ReturnType<typeof createAccountEraser>;
	readonly activityReads: ReturnType<typeof createActivityReads>;
	readonly aiUsage: ReturnType<typeof createAiUsage>;
	readonly albumCatalog: ReturnType<typeof createAlbumCatalog>;
	readonly albumLinks: ReturnType<typeof createAlbumLinkRepository>;
	readonly albumOpenings: ReturnType<typeof createAlbumOpeningPurge>;
	readonly auditLog: ReturnType<typeof createAuditLog>;
	readonly collectionReads: ReturnType<typeof createCollectionReads>;
	readonly collections: ReturnType<typeof createCollectionRepository>;
	readonly contents: ReturnType<typeof createFileContentRepository>;
	readonly deletionQueue: ReturnType<typeof createObjectDeletionQueue>;
	readonly documentReads: ReturnType<typeof createDocumentReads>;
	readonly events: ReturnType<typeof createNodeEventLog>;
	readonly fileFields: ReturnType<typeof createFileFieldsRepository>;
	readonly nodeSummaries: ReturnType<typeof createNodeSummaries>;
	readonly nodes: ReturnType<typeof createNodeRepository>;
	readonly notes: ReturnType<typeof createNoteRepository>;
	readonly notificationReads: ReturnType<typeof createNotificationReads>;
	readonly notificationState: ReturnType<typeof createNotificationState>;
	readonly rewindReader: ReturnType<typeof createRewindReader>;
	readonly rules: ReturnType<typeof createRuleRepository>;
	readonly sessions: ReturnType<typeof createSessionRepository>;
	readonly shares: ReturnType<typeof createShareLinkRepository>;
	readonly storageReads: ReturnType<typeof createStorageReads>;
	readonly summaries: ReturnType<typeof createSummaryCache>;
	readonly trash: ReturnType<typeof createTrashRepository>;
	readonly uploadLinks: ReturnType<typeof createUploadLinkRepository>;
	readonly uploads: ReturnType<typeof createUploadRepository>;
	readonly usage: ReturnType<typeof createUsageReader>;
	readonly versions: ReturnType<typeof createFileVersionRepository>;
	readonly views: ReturnType<typeof createDriveViews>;
};

// The adapters outside the database that several areas share.
export type Adapters = {
	readonly storage: FileStorage;
	readonly signer: DownloadUrlSigner;
	readonly passwords: PasswordHasher;
	readonly productEvents: ProductEvents;
};

export function buildRepositories(database: Database): Repositories {
	return {
		accounts: createAccountRepository(database),
		accountEraser: createAccountEraser(database),
		activityReads: createActivityReads(database),
		aiUsage: createAiUsage(database),
		albumCatalog: createAlbumCatalog(database),
		albumLinks: createAlbumLinkRepository(database),
		albumOpenings: createAlbumOpeningPurge(database),
		auditLog: createAuditLog(database),
		collectionReads: createCollectionReads(database),
		collections: createCollectionRepository(database),
		contents: createFileContentRepository(database),
		deletionQueue: createObjectDeletionQueue(database),
		documentReads: createDocumentReads(database),
		events: createNodeEventLog(database),
		fileFields: createFileFieldsRepository(database),
		nodeSummaries: createNodeSummaries(database),
		nodes: createNodeRepository(database),
		notes: createNoteRepository(database),
		notificationReads: createNotificationReads(database),
		notificationState: createNotificationState(database),
		rewindReader: createRewindReader(database),
		rules: createRuleRepository(database),
		sessions: createSessionRepository(database),
		shares: createShareLinkRepository(database),
		storageReads: createStorageReads(database),
		summaries: createSummaryCache(database),
		trash: createTrashRepository(database),
		uploadLinks: createUploadLinkRepository(database),
		uploads: createUploadRepository(database),
		usage: createUsageReader(database),
		versions: createFileVersionRepository(database),
		views: createDriveViews(database),
	};
}
