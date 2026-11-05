import type pg from 'pg';

import { buildStartWithSamples } from './application/account/startWithSamples';
import type { AssistantModel } from './application/ai/assistantModel';
import type { IdentityProvider } from './application/auth/identityProvider';
import type { DownloadUrlSigner } from './application/files/downloadUrlSigner';
import type { FileStorage } from './application/files/fileStorage';
import type { ProductEvents } from './application/shared/productEvents';
import { buildAccountServices } from './composition/accountServices';
import { buildAiServices } from './composition/aiServices';
import { buildDriveServices } from './composition/driveServices';
import { buildFileServices, buildUploadLinkServices } from './composition/fileServices';
import { buildRepositories, type Adapters } from './composition/repositories';
import { buildSharingServices } from './composition/sharingServices';
import { buildRewindServices, buildTrashServices } from './composition/trashServices';
import { createDatabase, isDatabaseReachable } from './infrastructure/database/database';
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

/**
 * Wires the use cases to their real adapters, one area at a time: what an area takes from another is
 * a parameter of its builder. The tests call it too, with a fake identity provider and the storage
 * container of the test run.
 */
export function buildAppServices(dependencies: ServiceDependencies): AppServices {
	const { pool, identityProvider, assistantModel, productEvents } = dependencies;
	const repositories = buildRepositories(createDatabase(pool));
	const adapters: Adapters = { storage: dependencies.storage, signer: dependencies.signer, passwords: createArgon2PasswordHasher(), productEvents };
	const account = buildAccountServices(repositories, adapters);
	const drive = buildDriveServices(repositories, adapters);
	const files = buildFileServices(repositories, adapters);
	const uploadLinks = buildUploadLinkServices(repositories, adapters, files);
	const trash = buildTrashServices(repositories, adapters);
	const sharing = buildSharingServices(repositories, adapters);
	const rewindSteps = { restoreFileVersion: files.restoreFileVersion, restoreFromTrash: trash.restoreFromTrash, moveToTrash: trash.moveToTrash };
	const rewind = buildRewindServices(repositories, rewindSteps);
	// Written through the browser's own use cases; a write that fails half way goes to the trash.
	const sampleDrive = createSampleDrive({ createFolder: drive.createFolder, startUpload: files.startUpload, completeUpload: files.completeUpload });
	const startWithSamples = buildStartWithSamples({ createFolder: drive.createFolder, moveToTrash: trash.moveToTrash, samples: sampleDrive });
	const assistantSources = { ...drive, ...sharing, ...rewind, getUsage: account.getUsage, listTrash: trash.listTrash };
	const ai = buildAiServices(repositories, adapters, { model: assistantModel, sources: assistantSources });

	return {
		checkDatabase: () => isDatabaseReachable(pool),
		identityProvider,
		isAssistantAvailable: assistantModel.isAvailable,
		productEvents,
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
