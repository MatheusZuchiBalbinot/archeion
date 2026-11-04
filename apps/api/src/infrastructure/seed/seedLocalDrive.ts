import { nodeNameSchema, summaryLanguageSchema, type NodeId, type UserId } from '@archeion/shared';

import type { IdentityProvider } from '../../application/auth/identityProvider';
import { WHOLE_FOLDER } from '../../application/nodes/nodeRepository';
import type { ProductEvents } from '../../application/shared/productEvents';
import { buildAppServices, buildStartupTasks } from '../../composition';
import { loadConfig } from '../../config';
import type { StoredFile } from '../../domain/nodes/node';
import { assertUnreachable } from '../../lib/assertUnreachable';
import { unavailableAssistantModel } from '../ai/unavailableAssistantModel';
import { createDatabase, createPool } from '../database/database';
import { createAccountRepository } from '../database/drizzleAccountRepository';
import { createFileContentRepository } from '../database/drizzleFileContentRepository';
import { createFileFieldsRepository } from '../database/drizzleFileFieldsRepository';
import { createSummaryCache } from '../database/drizzleSummaryCache';
import { createS3DownloadUrlSigner } from '../storage/s3DownloadUrlSigner';
import { createS3Client, createS3FileStorage } from '../storage/s3FileStorage';
import { BRUNO_FILES, RULED_INVOICE, SAMPLE_DRIVE, SAMPLE_ROOT_FILES, SAMPLE_TRASHED, type SeedFile, type SeedFolder } from './driveContent';
import { SAMPLE_FIELDS, SAMPLE_SUMMARIES } from './modelReadings';
import { pdfDocument, spreadsheet, wordDocument } from './sampleDocuments';
import { landscapePng } from './samplePhotos';

type Services = ReturnType<typeof buildAppServices>;

type Seeder = {
	readonly services: Services;
	readonly ownerId: UserId;
	readonly rootFolderId: NodeId;
	// Every file and folder made, by name, for the steps that act on one of them.
	readonly made: Map<string, NodeId>;
	// When each file last changed, to set once everything is in.
	readonly ages: Map<NodeId, number>;
};

// The local Dex users (deploy/local/dex.yaml), and the subject Dex gives them: its local connector
// encodes the user's id and the connector's name, as base64 of a small protobuf message.
const ANA = { email: 'ana@example.com', userId: '3f0c2a9e-6b1d-4c8e-9a57-2d4e8b1f6c03' };
const BRUNO = { email: 'bruno@example.com', userId: '9b7e4d21-0c3a-4f6b-8e15-7a2c9d3b5e48' };
const LOCAL_CONNECTOR = 'local';
const ONE_WEEK_SECONDS = 7 * 24 * 3600;
const NAME_ORDER = { field: 'name', direction: 'asc' } as const;

// What the seed does is not anyone using the product: it counts nothing.
const seedProductEvents: ProductEvents = { record: () => undefined };

// The sign-in never runs here: the seed makes the accounts as the first sign-in would.
const offlineIdentityProvider: IdentityProvider = {
	startSignIn: () => Promise.reject(new Error('The seed does not sign in')),
	finishSignIn: () => Promise.reject(new Error('The seed does not sign in')),
	buildLogoutUrl: () => null,
};

/**
 * `pnpm local:seed`: a drive with real files for the local users (PDFs, Word and Excel files,
 * Markdown, CSV, photos with their dates), made through the app's own use cases, so every check
 * runs on them; then versions, favorites, links, a rule and the trash, and the content index read
 * through. Only on an empty drive: `pnpm local:reset` starts over.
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

		const anaSeeder: Seeder = { services, ownerId: ana.id, rootFolderId: ana.rootFolderId, made: new Map(), ages: new Map() };
		const brunoSeeder: Seeder = { services, ownerId: bruno.id, rootFolderId: bruno.rootFolderId, made: new Map(), ages: new Map() };

		log('Criando o drive da Ana…');
		await seedFolders(anaSeeder, ana.rootFolderId, SAMPLE_DRIVE);
		await seedFiles(anaSeeder, ana.rootFolderId, SAMPLE_ROOT_FILES);
		await seedExtras(anaSeeder);
		await seedFiles(brunoSeeder, bruno.rootFolderId, BRUNO_FILES);
		await setAges(pool, [...anaSeeder.ages, ...brunoSeeder.ages]);

		log('Lendo o conteúdo dos arquivos…');
		await readAllContents(buildStartupTasks({ pool, storage, contentSigner: signer }));
		log('Gravando o que o modelo teria lido…');
		await keepModelReadings(database, anaSeeder);
		log('Pronto. Entre como ana@example.com (senha "password") e explore; bruno@example.com tem um drive pequeno à parte.');
	} finally {
		await pool.end();
	}
}

async function seedFolders(seeder: Seeder, parentId: NodeId, folders: ReadonlyArray<SeedFolder>): Promise<void> {
	for (const folder of folders) {
		const made = await seeder.services.createFolder({ ownerId: seeder.ownerId, parentId, name: nodeNameSchema.parse(folder.name) });

		seeder.made.set(folder.name, made.id);
		await seedFolders(seeder, made.id, folder.folders);
		await seedFiles(seeder, made.id, folder.files);
	}
}

async function seedFiles(seeder: Seeder, parentId: NodeId, files: ReadonlyArray<SeedFile>): Promise<void> {
	for (const file of files) {
		const id = await upload(seeder, parentId, file);

		seeder.made.set(file.name, id);
		seeder.ages.set(id, file.daysAgo);
		log(`  ${file.name}`);
	}
}

/**
 * The same two halves as the browser: a presigned form, the bytes posted straight to storage, then
 * the content check. A name already in the folder becomes a new version of that file.
 */
async function upload(seeder: Seeder, parentId: NodeId, file: SeedFile): Promise<NodeId> {
	const bytes = await bytesOf(file);
	const startInput = {
		ownerId: seeder.ownerId,
		parentId,
		name: nodeNameSchema.parse(file.name),
		sizeBytes: bytes.length,
		onConflict: 'replace' as const,
	};
	const ticket = await seeder.services.startUpload(startInput);
	const form = new FormData();

	for (const [name, value] of Object.entries(ticket.fields)) {
		form.append(name, value);
	}

	form.append('file', new Blob([bytes]));

	const response = await fetch(ticket.url, { method: 'POST', body: form });

	if (!response.ok) {
		throw new Error(`Storage refused ${file.name}: ${String(response.status)}`);
	}

	const completed = await seeder.services.completeUpload({ ownerId: seeder.ownerId, uploadId: ticket.uploadId, source: 'owner' });

	return completed.id;
}

async function bytesOf(file: SeedFile): Promise<Uint8Array> {
	switch (file.kind) {
		case 'text':
			return new TextEncoder().encode(file.text);
		case 'pdf':
			return pdfDocument(file.title, file.pages);
		case 'word':
			return wordDocument(file.title, file.paragraphs);
		case 'sheet':
			return spreadsheet(file.sheets);
		case 'photo':
			return landscapePng(file.photo);
		default:
			return assertUnreachable(file);
	}
}

// What makes a drive look lived in: favorites, links, a rule at work, the trash.
async function seedExtras(seeder: Seeder): Promise<void> {
	const { services, ownerId } = seeder;

	function idOf(name: string): NodeId {
		const id = seeder.made.get(name);

		if (id === undefined) {
			throw new Error(`The seed made no item named ${name}`);
		}

		return id;
	}

	for (const name of ['Contrato de aluguel.pdf', 'Roteiro Lisboa 2025.md', 'Fotos']) {
		await services.setStarred({ ownerId, nodeId: idOf(name), isStarred: true });
	}

	const curriculum = {
		ownerId,
		fileId: idOf('Currículo - Ana Souza.pdf'),
		expiresInSeconds: ONE_WEEK_SECONDS,
		password: 'curriculo',
		maxAccesses: 20,
		requestId: 'seed',
	};
	const itinerary = {
		ownerId,
		fileId: idOf('Roteiro Lisboa 2025.md'),
		expiresInSeconds: ONE_WEEK_SECONDS,
		password: null,
		maxAccesses: null,
		requestId: 'seed',
	};
	const accountantInbox = { ownerId, folderId: idOf('2026'), expiresInSeconds: ONE_WEEK_SECONDS, password: null, maxFiles: 50, requestId: 'seed' };

	await services.createShareLink(curriculum);
	await services.createShareLink(itinerary);
	await services.createUploadLink(accountantInbox);
	await services.manageRules.create({ ownerId, nameContains: 'nota fiscal', fileType: 'document', destinationId: idOf('2026') });
	await seedFiles(seeder, seeder.rootFolderId, [RULED_INVOICE]);

	for (const file of SAMPLE_TRASHED) {
		await services.moveToTrash({ ownerId, nodeId: await upload(seeder, idOf('Trabalho'), file) });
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

async function readAllContents(tasks: ReturnType<typeof buildStartupTasks>): Promise<void> {
	let round = await tasks.indexUnreadContents();

	while (round.indexed > 0) {
		for (const failure of round.failures) {
			log(`  não foi possível ler ${failure.fileId}: ${String(failure.error)}`);
		}

		round = await tasks.indexUnreadContents();
	}
}

// After the content is read: the fields and the summaries are kept for the content they came from.
async function keepModelReadings(database: ReturnType<typeof createDatabase>, seeder: Seeder): Promise<void> {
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
