import type pg from 'pg';

import { summaryLanguageSchema, type NodeId } from '@archeion/shared';

import type { AccountMailer } from '../../application/auth/accountMailer';
import type { DownloadUrlSigner } from '../../application/files/downloadUrlSigner';
import type { FileStorage } from '../../application/files/fileStorage';
import { WHOLE_FOLDER } from '../../application/nodes/nodeRepository';
import type { FailureLog } from '../../application/shared/failureLog';
import type { ProductEvents } from '../../application/shared/productEvents';
import { buildAppServices } from '../../composition';
import { buildWorkerTasks } from '../../composition/workerTasks';
import type { Config } from '../../config';
import type { StoredFile } from '../../domain/nodes/node';
import type { User } from '../../domain/users/user';
import { unavailableAssistantModel } from '../../infrastructure/ai/unavailableAssistantModel';
import { createDatabase, createPool, type Database } from '../../infrastructure/database/database';
import { createFileContentRepository } from '../../infrastructure/database/drizzleFileContentRepository';
import { createFileFieldsRepository } from '../../infrastructure/database/drizzleFileFieldsRepository';
import { createLocalAccounts } from '../../infrastructure/database/drizzleLocalAccounts';
import { createSummaryCache } from '../../infrastructure/database/drizzleSummaryCache';
import { createArgon2PasswordHasher } from '../../infrastructure/security/argon2PasswordHasher';
import { BRUNO_FILES, SAMPLE_DRIVE, SAMPLE_ROOT_FILES } from '../../infrastructure/seed/driveContent';
import { writeDriveExtras, type ExtrasWriter } from '../../infrastructure/seed/driveExtras';
import { writeFiles, writeFolders } from '../../infrastructure/seed/driveWriter';
import { LOCAL_ACCOUNT_EMAILS, LOCAL_PASSWORD } from '../../infrastructure/seed/localAccounts';
import { SAMPLE_FIELDS, SAMPLE_SUMMARIES } from '../../infrastructure/seed/modelReadings';
import { createS3DownloadUrlSigner } from '../../infrastructure/storage/s3DownloadUrlSigner';
import { createS3Client, createS3FileStorage } from '../../infrastructure/storage/s3FileStorage';
import type { AppServices } from '../../interfaces/http/appServices';

const NAME_ORDER = { field: 'name', direction: 'asc' } as const;

// What the seed does is not anyone using the product: it counts nothing.
const seedProductEvents: ProductEvents = { record: () => undefined };

// The seed runs only the content reading of the worker, never the events' deliveries.
const seedMailer: AccountMailer = { send: () => Promise.resolve() };

// A history line the seed could not write is told, and the seed goes on as the API would.
const seedFailureLog: FailureLog = {
	warn(fields: object, message: string): void {
		process.stderr.write(`${message}: ${JSON.stringify(fields)}\n`);
	},
};

type SeedContext = {
	readonly pool: pg.Pool;
	readonly storage: FileStorage;
	readonly signer: DownloadUrlSigner;
	readonly database: Database;
	readonly services: AppServices;
};

/** Through the app's own use cases, so every check runs on the files. Skipped when Ana already has files. */
export async function writeSampleDrives(config: Config): Promise<void> {
	const context = createSeedContext(config);

	try {
		const { ana, bruno } = await ensureSampleAccounts(context);
		const hasSampleFiles = await hasFiles(context, ana);

		if (hasSampleFiles) {
			log('Drives de exemplo já estão lá.');

			return;
		}

		const anaSeeder = seederFor(context, ana);
		const brunoSeeder = seederFor(context, bruno);

		log('Criando os drives da Ana e do Bruno…');
		await writeDrives(context, anaSeeder, brunoSeeder);
		log('Lendo o conteúdo dos arquivos…');
		await readAllContents(workerTasksFor(context));
		log('Gravando o que o modelo teria lido…');
		await keepModelReadings(context.database, anaSeeder);
		log(`Pronto. Entre como ${ana.email} ou ${bruno.email}, com a senha "${LOCAL_PASSWORD}".`);
	} finally {
		await context.pool.end();
	}
}

function createSeedContext(config: Config): SeedContext {
	const pool = createPool(config.databaseUrl);
	const storageClient = createS3Client(config.storage);
	const storage = createS3FileStorage(storageClient, config.storage.bucket);
	const signer = createS3DownloadUrlSigner(storageClient, config.storage.bucket);
	const passwords = createArgon2PasswordHasher();
	const appDependencies = {
		pool,
		passwords,
		storage,
		signer,
		assistantModel: unavailableAssistantModel,
		productEvents: seedProductEvents,
		failureLog: seedFailureLog,
		fileTypes: config.fileTypes,
	};
	const services = buildAppServices(appDependencies);

	return { pool, storage, signer, database: createDatabase(pool), services };
}

async function ensureSampleAccounts(context: SeedContext): Promise<{ readonly ana: User; readonly bruno: User }> {
	const accounts = createLocalAccounts(context.database);
	const passwordHash = await createArgon2PasswordHasher().hash(LOCAL_PASSWORD);
	const ana = await accounts.ensure(LOCAL_ACCOUNT_EMAILS.ana, passwordHash);
	const bruno = await accounts.ensure(LOCAL_ACCOUNT_EMAILS.bruno, passwordHash);

	return { ana, bruno };
}

async function hasFiles(context: SeedContext, account: User): Promise<boolean> {
	const firstItemQuery = {
		ownerId: account.id,
		folderId: account.rootFolderId,
		order: NAME_ORDER,
		filter: WHOLE_FOLDER,
		cursor: null,
		limit: 1,
	};
	const firstPage = await context.services.listFolderChildren(firstItemQuery);

	return firstPage.items.length > 0;
}

function seederFor(context: SeedContext, account: User): ExtrasWriter {
	return {
		services: context.services,
		ownerId: account.id,
		rootFolderId: account.rootFolderId,
		made: new Map(),
		ages: new Map(),
	};
}

async function writeDrives(context: SeedContext, anaSeeder: ExtrasWriter, brunoSeeder: ExtrasWriter): Promise<void> {
	await writeFolders(anaSeeder, anaSeeder.rootFolderId, SAMPLE_DRIVE);
	await writeFiles(anaSeeder, anaSeeder.rootFolderId, SAMPLE_ROOT_FILES);
	await writeDriveExtras(anaSeeder);
	await writeFiles(brunoSeeder, brunoSeeder.rootFolderId, BRUNO_FILES);
	await setAges(context.pool, [...anaSeeder.ages, ...brunoSeeder.ages]);
}

function workerTasksFor(context: SeedContext): ReturnType<typeof buildWorkerTasks> {
	const workerDependencies = {
		pool: context.pool,
		storage: context.storage,
		contentSigner: context.signer,
		failureLog: seedFailureLog,
		mailer: seedMailer,
		productEvents: seedProductEvents,
	};

	return buildWorkerTasks(workerDependencies);
}

// The files were all made today: each gets the date it would have in a drive used for years.
async function setAges(pool: pg.Pool, ages: ReadonlyArray<readonly [NodeId, number]>): Promise<void> {
	for (const [nodeId, daysAgo] of ages) {
		await pool.query(
			`update nodes set created_at = now() - make_interval(days => $2), updated_at = now() - make_interval(days => $2) where id = $1`,
			[nodeId, daysAgo],
		);
		await pool.query(
			`update node_events set created_at = now() - make_interval(days => $2) where node_id = $1 and kind = 'created'`,
			[nodeId, daysAgo],
		);
	}
}

async function readAllContents(tasks: ReturnType<typeof buildWorkerTasks>): Promise<void> {
	let round = await tasks.indexUnreadContents();

	while (round.indexed > 0) {
		for (const failure of round.failures) {
			log(`  não foi possível ler ${failure.fileId}: ${String(failure.error)}`);
		}

		round = await tasks.indexUnreadContents();
	}
}

// After the content is read: the fields and the summaries are kept for the content they came from.
async function keepModelReadings(database: Database, seeder: ExtrasWriter): Promise<void> {
	const contents = createFileContentRepository(database);
	const fields = createFileFieldsRepository(database);
	const summaries = createSummaryCache(database);

	async function storedFileNamed(name: string): Promise<StoredFile> {
		const id = seeder.made.get(name);
		const found = id === undefined ? null : await contents.findContent(seeder.ownerId, id);

		if (found === null) {
			throw new Error(`The seed made no file named ${name}`);
		}

		return found.file;
	}

	for (const [name, read] of SAMPLE_FIELDS) {
		await fields.save(await storedFileNamed(name), read);
	}

	for (const [name, byLanguage] of SAMPLE_SUMMARIES) {
		const file = await storedFileNamed(name);

		for (const language of summaryLanguageSchema.options) {
			await summaries.save(file, language, byLanguage[language]);
		}
	}
}

function log(message: string): void {
	process.stdout.write(`${message}\n`);
}
