import type { UserId } from '@archeion/shared';

import type { DownloadUrlSigner } from '../application/files/downloadUrlSigner';
import type { FileStorage } from '../application/files/fileStorage';
import type { NodeTransaction } from '../application/nodes/nodeRepository';
import type { Clock } from '../application/shared/clock';
import type { EventPublisher } from '../application/shared/domainEvents';
import type { FailureLog } from '../application/shared/failureLog';
import type { PasswordHasher } from '../application/shared/passwordHasher';
import type { ProductEvents } from '../application/shared/productEvents';
import type { Atomically, Transact } from '../application/shared/transact';
import type { TrashTransaction } from '../application/trash/trashRepository';
import { NameConflictError } from '../domain/errors';
import type { FileTypePolicy } from '../domain/files/fileTypePolicy';
import { createUsageReader, createUsageReservations, lockOwner } from '../infrastructure/database/accountUsage';
import type { Database } from '../infrastructure/database/database';
import { createAccountEraser } from '../infrastructure/database/drizzleAccountEraser';
import { createAccountLinks } from '../infrastructure/database/drizzleAccountLinks';
import { createAccountRepository } from '../infrastructure/database/drizzleAccountRepository';
import { createActiveLinkReads } from '../infrastructure/database/drizzleActiveLinkReads';
import { createActivityReads } from '../infrastructure/database/drizzleActivityReads';
import { createAiUsage } from '../infrastructure/database/drizzleAiUsage';
import { createAlbumCatalog } from '../infrastructure/database/drizzleAlbumCatalog';
import { createAlbumLinkRepository, createAlbumOpeningPurge } from '../infrastructure/database/drizzleAlbumLinkRepository';
import { createAssistantConversations } from '../infrastructure/database/drizzleAssistantConversations';
import { createAuditLog, createFailedSignInPurge } from '../infrastructure/database/drizzleAuditLog';
import { createCollectionReads } from '../infrastructure/database/drizzleCollectionReads';
import { createCollectionRepository } from '../infrastructure/database/drizzleCollectionRepository';
import { createCopyItemQueue } from '../infrastructure/database/drizzleCopyItemQueue';
import { createCopyJobs } from '../infrastructure/database/drizzleCopyJobs';
import { createCopyNodes } from '../infrastructure/database/drizzleCopyNodes';
import { createDeliveryQueue } from '../infrastructure/database/drizzleDeliveryQueue';
import { createDocumentReads } from '../infrastructure/database/drizzleDocumentReads';
import { createDomainEventPurge } from '../infrastructure/database/drizzleDomainEventPurge';
import { createDriveViews } from '../infrastructure/database/drizzleDriveViews';
import { createEventPublisher } from '../infrastructure/database/drizzleEventPublisher';
import { createFailedPasswordTries } from '../infrastructure/database/drizzleFailedPasswordTries';
import { createFileContentRepository } from '../infrastructure/database/drizzleFileContentRepository';
import { createFileFieldsRepository } from '../infrastructure/database/drizzleFileFieldsRepository';
import { createFileUploadRepository } from '../infrastructure/database/drizzleFileUploadRepository';
import { createFileVersionRepository } from '../infrastructure/database/drizzleFileVersionRepository';
import { createFolderLinkRepository } from '../infrastructure/database/drizzleFolderLinkRepository';
import { createNodeEventLog } from '../infrastructure/database/drizzleNodeEventLog';
import { createNodeRepository, createNodeTransaction } from '../infrastructure/database/drizzleNodeRepository';
import { createNodeSummaries } from '../infrastructure/database/drizzleNodeSummaries';
import { createNoteRepository } from '../infrastructure/database/drizzleNoteRepository';
import { createNotificationReads } from '../infrastructure/database/drizzleNotificationReads';
import { createObjectDeletionQueue } from '../infrastructure/database/drizzleObjectDeletionQueue';
import { createRewindJobRepository } from '../infrastructure/database/drizzleRewindJobRepository';
import { createRewindReader } from '../infrastructure/database/drizzleRewindReader';
import { createRuleRepository } from '../infrastructure/database/drizzleRuleRepository';
import { createSessionRepository } from '../infrastructure/database/drizzleSessionRepository';
import { createShareLinkRepository } from '../infrastructure/database/drizzleShareLinkRepository';
import { createStorageReads } from '../infrastructure/database/drizzleStorageReads';
import { createSummaryCache } from '../infrastructure/database/drizzleSummaryCache';
import { createTrashRepository, createTrashTransaction } from '../infrastructure/database/drizzleTrashRepository';
import { createUploadLinkRepository } from '../infrastructure/database/drizzleUploadLinkRepository';
import { createUploadRepository } from '../infrastructure/database/drizzleUploadRepository';
import { createUsageAudit } from '../infrastructure/database/drizzleUsageAudit';
import { createWorkerHeartbeats } from '../infrastructure/database/drizzleWorkerHeartbeats';
import { isNameConflict } from '../infrastructure/database/nodeRows';

// Every adapter over the database, made once per process. Each is the port its factory returns.
export type Repositories = {
	readonly accounts: ReturnType<typeof createAccountRepository>;
	readonly accountEraser: ReturnType<typeof createAccountEraser>;
	readonly accountLinks: ReturnType<typeof createAccountLinks>;
	readonly activityReads: ReturnType<typeof createActivityReads>;
	readonly aiUsage: ReturnType<typeof createAiUsage>;
	readonly albumCatalog: ReturnType<typeof createAlbumCatalog>;
	readonly albumLinks: ReturnType<typeof createAlbumLinkRepository>;
	readonly albumOpenings: ReturnType<typeof createAlbumOpeningPurge>;
	readonly auditLog: ReturnType<typeof createAuditLog>;
	readonly failedSignIns: ReturnType<typeof createFailedSignInPurge>;
	readonly domainEventPurge: ReturnType<typeof createDomainEventPurge>;
	readonly failedPasswordTries: ReturnType<typeof createFailedPasswordTries>;
	readonly collectionReads: ReturnType<typeof createCollectionReads>;
	readonly collections: ReturnType<typeof createCollectionRepository>;
	readonly contents: ReturnType<typeof createFileContentRepository>;
	readonly deletionQueue: ReturnType<typeof createObjectDeletionQueue>;
	readonly deliveries: ReturnType<typeof createDeliveryQueue>;
	readonly documentReads: ReturnType<typeof createDocumentReads>;
	readonly history: ReturnType<typeof createNodeEventLog>;
	readonly fileFields: ReturnType<typeof createFileFieldsRepository>;
	readonly folderLinks: ReturnType<typeof createFolderLinkRepository>;
	readonly nodeSummaries: ReturnType<typeof createNodeSummaries>;
	readonly nodes: ReturnType<typeof createNodeRepository>;
	readonly notes: ReturnType<typeof createNoteRepository>;
	readonly notificationReads: ReturnType<typeof createNotificationReads>;
	readonly rewindJobs: ReturnType<typeof createRewindJobRepository>;
	readonly rewindReader: ReturnType<typeof createRewindReader>;
	readonly rules: ReturnType<typeof createRuleRepository>;
	readonly sessions: ReturnType<typeof createSessionRepository>;
	readonly shares: ReturnType<typeof createShareLinkRepository>;
	readonly activeLinkReads: ReturnType<typeof createActiveLinkReads>;
	readonly storageReads: ReturnType<typeof createStorageReads>;
	readonly summaries: ReturnType<typeof createSummaryCache>;
	readonly trash: ReturnType<typeof createTrashRepository>;
	readonly uploadLinks: ReturnType<typeof createUploadLinkRepository>;
	readonly uploads: ReturnType<typeof createUploadRepository>;
	readonly fileUploads: ReturnType<typeof createFileUploadRepository>;
	readonly copyNodes: ReturnType<typeof createCopyNodes>;
	readonly copyJobs: ReturnType<typeof createCopyJobs>;
	readonly copyItems: ReturnType<typeof createCopyItemQueue>;
	readonly reservations: ReturnType<typeof createUsageReservations>;
	readonly usage: ReturnType<typeof createUsageReader>;
	readonly versions: ReturnType<typeof createFileVersionRepository>;
	readonly views: ReturnType<typeof createDriveViews>;
	readonly heartbeats: ReturnType<typeof createWorkerHeartbeats>;
	readonly usageAudit: ReturnType<typeof createUsageAudit>;
	readonly assistantConversations: ReturnType<typeof createAssistantConversations>;
	// Every repository above on one transaction, the owner's row locked first: a flow that writes
	// more than once, the security trail and its events included, commits or rolls back whole.
	readonly transact: Transact<OwnerTransactionRepositories>;
	readonly atomically: Atomically<TransactionRepositories>;
};

// Inside a transaction only: an event published there commits with the change it tells of.
export type TransactionRepositories = Repositories & {
	readonly events: EventPublisher;
};

// Inside `transact` only, which holds the owner's lock: the moves and the trash of that owner.
export type OwnerTransactionRepositories = TransactionRepositories & {
	readonly lockedNodes: NodeTransaction;
	readonly lockedTrash: TrashTransaction;
};

// The adapters outside the database that several areas share.
export type Adapters = {
	readonly storage: FileStorage;
	readonly signer: DownloadUrlSigner;
	readonly passwords: PasswordHasher;
	readonly productEvents: ProductEvents;
	readonly clock: Clock;
	readonly failureLog: FailureLog;
	readonly fileTypes: FileTypePolicy;
};

export function buildRepositories(database: Database): Repositories {
	return {
		accounts: createAccountRepository(database),
		accountEraser: createAccountEraser(database),
		accountLinks: createAccountLinks(database),
		activityReads: createActivityReads(database),
		aiUsage: createAiUsage(database),
		albumCatalog: createAlbumCatalog(database),
		albumLinks: createAlbumLinkRepository(database),
		albumOpenings: createAlbumOpeningPurge(database),
		auditLog: createAuditLog(database),
		failedSignIns: createFailedSignInPurge(database),
		domainEventPurge: createDomainEventPurge(database),
		failedPasswordTries: createFailedPasswordTries(database),
		collectionReads: createCollectionReads(database),
		collections: createCollectionRepository(database),
		contents: createFileContentRepository(database),
		deletionQueue: createObjectDeletionQueue(database),
		deliveries: createDeliveryQueue(database),
		documentReads: createDocumentReads(database),
		history: createNodeEventLog(database),
		fileFields: createFileFieldsRepository(database),
		folderLinks: createFolderLinkRepository(database),
		nodeSummaries: createNodeSummaries(database),
		nodes: createNodeRepository(database),
		notes: createNoteRepository(database),
		notificationReads: createNotificationReads(database),
		rewindJobs: createRewindJobRepository(database),
		rewindReader: createRewindReader(database),
		rules: createRuleRepository(database),
		sessions: createSessionRepository(database),
		shares: createShareLinkRepository(database),
		activeLinkReads: createActiveLinkReads(database),
		storageReads: createStorageReads(database),
		summaries: createSummaryCache(database),
		trash: createTrashRepository(database),
		uploadLinks: createUploadLinkRepository(database),
		uploads: createUploadRepository(database),
		fileUploads: createFileUploadRepository(database),
		copyNodes: createCopyNodes(database),
		copyJobs: createCopyJobs(database),
		copyItems: createCopyItemQueue(database),
		reservations: createUsageReservations(database),
		usage: createUsageReader(database),
		versions: createFileVersionRepository(database),
		views: createDriveViews(database),
		heartbeats: createWorkerHeartbeats(database),
		usageAudit: createUsageAudit(database),
		assistantConversations: createAssistantConversations(database),
		transact: (ownerId, work) => toldAsConflict(database.transaction((transaction) => inOwnerTransaction(transaction, ownerId, work))),
		atomically: (work) => toldAsConflict(database.transaction((transaction) => work(transactionRepositories(transaction)))),
	};
}

async function inOwnerTransaction<T>(
	transaction: Database,
	ownerId: UserId,
	work: (repositories: OwnerTransactionRepositories) => Promise<T>,
): Promise<T> {
	await lockOwner(transaction, ownerId);

	const locked = { lockedNodes: createNodeTransaction(transaction, ownerId), lockedTrash: createTrashTransaction(transaction, ownerId) };

	return work({ ...transactionRepositories(transaction), ...locked });
}

// A name taken in a folder is the domain's conflict, whatever adapter wrote it: the unique index
// arbitrates, and its violation ends the transaction, so it is told here once.
async function toldAsConflict<T>(transaction: Promise<T>): Promise<T> {
	try {
		return await transaction;
	} catch (error) {
		if (isNameConflict(error)) {
			throw new NameConflictError('An item with this name already exists here', { cause: error });
		}

		throw error;
	}
}

function transactionRepositories(transaction: Database): TransactionRepositories {
	return { ...buildRepositories(transaction), events: createEventPublisher(transaction) };
}
