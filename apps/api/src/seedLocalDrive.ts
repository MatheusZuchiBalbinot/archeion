import { summaryLanguageSchema, type NodeId } from '@archeion/shared';

import type { IdentityProvider } from './application/auth/identityProvider';
import { WHOLE_FOLDER } from './application/nodes/nodeRepository';
import type { FailureLog } from './application/shared/failureLog';
import type { ProductEvents } from './application/shared/productEvents';
import { buildWorkerTasks } from './composition/workerTasks';
import type { StoredFile } from './domain/nodes/node';
import { unavailableAssistantModel } from './infrastructure/ai/unavailableAssistantModel';
import { createDatabase, createPool } from './infrastructure/database/database';
import { createAccountRepository } from './infrastructure/database/drizzleAccountRepository';
import { createFileContentRepository } from './infrastructure/database/drizzleFileContentRepository';
import { createFileFieldsRepository } from './infrastructure/database/drizzleFileFieldsRepository';
import { createSummaryCache } from './infrastructure/database/drizzleSummaryCache';
import { BRUNO_FILES, SAMPLE_DRIVE, SAMPLE_ROOT_FILES } from './infrastructure/seed/driveContent';
import { writeDriveExtras, type ExtrasWriter } from './infrastructure/seed/driveExtras';
import { SAMPLE_FIELDS, SAMPLE_SUMMARIES } from './infrastructure/seed/modelReadings';
import { writeFiles, writeFolders } from './infrastructure/seed/sampleDrive';
import { createS3DownloadUrlSigner } from './infrastructure/storage/s3DownloadUrlSigner';
import { createS3Client, createS3FileStorage } from './infrastructure/storage/s3FileStorage';
import { buildAppServices } from './composition';
import { loadConfig } from './config';

// The local Dex users (deploy/local/dex.yaml), and the subject Dex gives them: its local connector
// encodes the user's id and the connector's name, as base64 of a small protobuf message.
const ANA = { email: 'ana@example.com', userId: '3f0c2a9e-6b1d-4c8e-9a57-2d4e8b1f6c03' };
const BRUNO = { email: 'bruno@example.com', userId: '9b7e4d21-0c3a-4f6b-8e15-7a2c9d3b5e48' };
const LOCAL_CONNECTOR = 'local';
const NAME_ORDER = { field: 'name', direction: 'asc' } as const;

// What the seed does is not anyone using the product: it counts nothing.
const seedProductEvents: ProductEvents = { record: () => undefined };

// A history line the seed could not write is told, and the seed goes on as the API would.
const seedFailureLog: FailureLog = {
	warn(fields: object, message: string): void {
		process.stderr.write(`${message}: ${JSON.stringify(fields)}\n`);
	},
};

// The sign-in never runs here: the seed makes the accounts as the first sign-in would.
const offlineIdentityProvider: IdentityProvider = {
	startSignIn: () => Promise.reject(new Error('The seed does not sign in')),
	finishSignIn: () => Promise.reject(new Error('The seed does not sign in')),
	buildLogoutUrl: () => Promise.resolve(null),
};

/**
 * `pnpm local:seed`: a drive with real files for the local users (PDFs, Word and Excel files,
 * Markdown, CSV, photos with their dates), made through the app's own use cases, so every check
 * runs on them; then versions, favorites, links, a rule, the trash, a note and an album, and the
 * content index read through. Only on an empty drive: `pnpm local:reset` starts over.
 */
async function seed(): Promise<void> {
	const config = loadConfig(process.env);
	const pool = createPool(config.databaseUrl);
	const storageClient = createS3Client(config.storage);
	const storage = createS3FileStorage(storageClient, config.storage.bucket);
	const signer = createS3DownloadUrlSigner(storageClient, config.storage.bucket);
	const services = buildAppServices({
		pool,
		identityProvider: offlineIdentityProvider,
		storage,
		signer,
		assistantModel: unavailableAssistantModel,
		productEvents: seedProductEvents,
		failureLog: seedFailureLog,
		fileTypes: config.fileTypes,
	});
	const database = createDatabase(pool);
	const accounts = createAccountRepository(database);

	try {
		const ana = await accounts.findOrCreateBySubject({ subject: dexLocalSubject(ANA.userId), email: ANA.email });
		const bruno = await accounts.findOrCreateBySubject({ subject: dexLocalSubject(BRUNO.userId), email: BRUNO.email });
		const firstItemQuery = { ownerId: ana.id, folderId: ana.rootFolderId, order: NAME_ORDER, filter: WHOLE_FOLDER, cursor: undefined, limit: 1 };
		const existing = await services.listFolderChildren(firstItemQuery);

		if (existing.items.length > 0) {
			log('A Ana já tem arquivos: nada foi criado. Para recomeçar do zero, rode pnpm local:reset e depois pnpm local:seed.');

			return;
		}

		const anaSeeder: ExtrasWriter = { services, ownerId: ana.id, rootFolderId: ana.rootFolderId, made: new Map(), ages: new Map() };
		const brunoSeeder: ExtrasWriter = { services, ownerId: bruno.id, rootFolderId: bruno.rootFolderId, made: new Map(), ages: new Map() };

		log('Criando o drive da Ana…');
		await writeFolders(anaSeeder, ana.rootFolderId, SAMPLE_DRIVE);
		await writeFiles(anaSeeder, ana.rootFolderId, SAMPLE_ROOT_FILES);
		await writeDriveExtras(anaSeeder);
		await writeFiles(brunoSeeder, bruno.rootFolderId, BRUNO_FILES);
		await setAges(pool, [...anaSeeder.ages, ...brunoSeeder.ages]);

		log('Lendo o conteúdo dos arquivos…');
		const workerTasks = buildWorkerTasks({ pool, storage, contentSigner: signer, failureLog: seedFailureLog });

		await readAllContents(workerTasks);
		log('Gravando o que o modelo teria lido…');
		await keepModelReadings(database, anaSeeder);
		log('Pronto. Entre como ana@example.com (senha "password") e explore; bruno@example.com tem um drive pequeno à parte.');
	} finally {
		await pool.end();
	}
}

// The files were all made today: each gets the date it would have in a drive used for years.
async function setAges(pool: ReturnType<typeof createPool>, ages: ReadonlyArray<readonly [NodeId, number]>): Promise<void> {
	for (const [nodeId, daysAgo] of ages) {
		await pool.query(
			`update nodes set created_at = now() - make_interval(days => $2), updated_at = now() - make_interval(days => $2) where id = $1`,
			[nodeId, daysAgo],
		);
		await pool.query(`update node_events set created_at = now() - make_interval(days => $2) where node_id = $1 and kind = 'created'`, [
			nodeId,
			daysAgo,
		]);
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
async function keepModelReadings(database: ReturnType<typeof createDatabase>, seeder: ExtrasWriter): Promise<void> {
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

function dexLocalSubject(userId: string): string {
	const id = Buffer.from(userId, 'utf8');
	const connector = Buffer.from(LOCAL_CONNECTOR, 'utf8');

	return Buffer.concat([Buffer.from([0x0a, id.length]), id, Buffer.from([0x12, connector.length]), connector])
		.toString('base64')
		.replace(/=+$/, '');
}

function log(message: string): void {
	process.stdout.write(`${message}\n`);
}

try {
	await seed();
} catch (error) {
	process.stderr.write(`O seed falhou: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
	process.exitCode = 1;
}
