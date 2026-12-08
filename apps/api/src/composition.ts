import type pg from 'pg';

import { buildResetDemoAccount, type ResetDemoAccount } from './application/account/resetDemoAccount';
import { buildStartWithSamples, type StartWithSamplesDependencies } from './application/account/startWithSamples';
import type { AssistantModel } from './application/ai/assistantModel';
import type { AssistantUseCaseReads } from './application/assistant/toolContext';
import type { DownloadUrlSigner } from './application/files/downloadUrlSigner';
import type { FileStorage } from './application/files/fileStorage';
import { buildIsWorkerAlive } from './application/operations/workerLiveness';
import { systemClock } from './application/shared/clock';
import type { FailureLog } from './application/shared/failureLog';
import type { PasswordHasher } from './application/shared/passwordHasher';
import type { ProductEvents } from './application/shared/productEvents';
import { buildAccountServices } from './composition/accountServices';
import { buildAiServices } from './composition/aiServices';
import { buildDriveServices } from './composition/driveServices';
import { buildFileServices, buildUploadLinkServices } from './composition/fileServices';
import { buildRepositories, type Adapters } from './composition/repositories';
import { buildSharingServices } from './composition/sharingServices';
import { buildRewindServices, buildTrashServices } from './composition/trashServices';
import { DRIVE_STREAM, FILE_TYPE_POLICY, LISTENER_RELISTEN_DELAY_MS } from './constants/archeion';
import type { FileTypePolicy } from './domain/files/fileTypePolicy';
import { createDatabase, isDatabaseReachable } from './infrastructure/database/database';
import { createAccountRepository } from './infrastructure/database/drizzleAccountRepository';
import { createDriveChangeFeed, type DriveChangeFeedInput } from './infrastructure/realtime/driveChangeFeed';
import { createSampleDrive } from './infrastructure/seed/sampleDrive';
import type { AppServices } from './interfaces/http/appServices';

export type ServiceDependencies = {
	readonly pool: pg.Pool;
	// Argon2id; the tests make it cheaper.
	readonly passwords: PasswordHasher;
	readonly storage: FileStorage;
	readonly signer: DownloadUrlSigner;
	readonly assistantModel: AssistantModel;
	readonly productEvents: ProductEvents;
	// Where failures that must not fail a request are told.
	readonly failureLog: FailureLog;
	readonly fileTypes: FileTypePolicy;
};

/**
 * Wires the use cases to their real adapters, one area at a time: what an area takes from another is
 * a parameter of its builder. The tests call it too, with the storage container of the test run.
 * The account emails go from the worker, which hears the events (`buildEventDeliveries`).
 */
export function buildAppServices(dependencies: ServiceDependencies): AppServices {
	const { pool, assistantModel, productEvents } = dependencies;
	const repositories = buildRepositories(createDatabase(pool));
	const adapters: Adapters = {
		storage: dependencies.storage,
		signer: dependencies.signer,
		passwords: dependencies.passwords,
		productEvents,
		clock: systemClock,
		failureLog: dependencies.failureLog,
		fileTypes: dependencies.fileTypes,
	};
	const account = buildAccountServices(repositories, adapters);
	const drive = buildDriveServices(repositories, adapters);
	const files = buildFileServices(repositories, adapters);
	const uploadLinks = buildUploadLinkServices(repositories, adapters, files);
	const trash = buildTrashServices(repositories, adapters);
	const sharing = buildSharingServices(repositories, adapters);
	const rewindSteps = { restoreFileVersion: files.restoreFileVersion, restoreFromTrash: trash.restoreFromTrash, moveToTrash: trash.moveToTrash };
	const rewind = buildRewindServices(repositories, adapters, rewindSteps);
	// Written through the browser's own use cases; a write that fails half way is deleted for good.
	const sampleDrive = createSampleDrive({ createFolder: drive.createFolder, startUpload: files.startUpload, completeUpload: files.completeUpload });
	const samplesDependencies: StartWithSamplesDependencies = {
		createFolder: drive.createFolder,
		moveToTrash: trash.moveToTrash,
		deleteFromTrash: trash.deleteFromTrash,
		samples: sampleDrive,
	};
	const startWithSamples = buildStartWithSamples(samplesDependencies);
	const assistantSources: AssistantUseCaseReads = {
		searchNodes: drive.searchNodes,
		listFolderChildren: drive.listFolderChildren,
		getUsage: account.getUsage,
		getStorageInsights: drive.getStorageInsights,
		listDriveActivity: drive.listDriveActivity,
		listTrash: trash.listTrash,
		searchFileContents: drive.searchFileContents,
		// The reading part only: creating, editing or deleting a collection never reaches the tools.
		manageCollections: { list: sharing.manageCollections.list },
		listCollectionItems: sharing.listCollectionItems,
		listDocuments: drive.listDocuments,
		listNotifications: drive.listNotifications,
		// The plan only: applying a rewind is the person's to confirm.
		rewindFolder: { plan: rewind.rewindFolder.plan },
	};
	const ai = buildAiServices(repositories, adapters, { model: assistantModel, sources: assistantSources });
	const driveChangeInput: DriveChangeFeedInput = {
		pool,
		failureLog: dependencies.failureLog,
		maxStreamsPerOwner: DRIVE_STREAM.maxPerOwner,
		relistenDelayMs: LISTENER_RELISTEN_DELAY_MS,
	};

	return {
		checkDatabase: () => isDatabaseReachable(pool),
		isWorkerAlive: buildIsWorkerAlive(repositories.heartbeats, systemClock),
		failedPasswordTries: repositories.failedPasswordTries,
		isAssistantAvailable: assistantModel.isAvailable,
		driveChanges: createDriveChangeFeed(driveChangeInput),
		acceptsDownloadOnlyFiles: dependencies.fileTypes === FILE_TYPE_POLICY.downloadOnlyToo,
		...account,
		...drive,
		...files,
		...uploadLinks,
		...trash,
		...sharing,
		...rewind,
		startWithSamples,
		...ai,
	};
}

/**
 * The reset of the shared demonstration, for the command a schedule runs: the same use cases as the
 * API's, so the account is erased and its drive written as any other.
 */
export function buildResetDemo(dependencies: ServiceDependencies): ResetDemoAccount {
	const services = buildAppServices(dependencies);
	const accounts = createAccountRepository(createDatabase(dependencies.pool));
	const samples = createSampleDrive({
		createFolder: services.createFolder,
		startUpload: services.startUpload,
		completeUpload: services.completeUpload,
	});

	return buildResetDemoAccount({ accounts, deleteAccount: services.deleteAccount, samples });
}
