import type { FastifyInstance } from 'fastify';
import type pg from 'pg';

import { createAnthropicAssistantModel } from './infrastructure/ai/anthropicAssistantModel';
import { unavailableAssistantModel } from './infrastructure/ai/unavailableAssistantModel';
import { createPool } from './infrastructure/database/database';
import { createOpenIdConnectProvider } from './infrastructure/oidc/openIdConnectProvider';
import { createS3DownloadUrlSigner } from './infrastructure/storage/s3DownloadUrlSigner';
import { createS3Client, createS3FileStorage } from './infrastructure/storage/s3FileStorage';
import { buildApp } from './interfaces/http/app';
import { buildAppServices, buildStartupTasks, type StartupTasks } from './composition';
import { loadConfig } from './config';

type RunningApp = {
	readonly app: FastifyInstance;
	readonly pool: pg.Pool;
	readonly cleanupTimer: NodeJS.Timeout;
	readonly stopIndexing: () => void;
};

const SHUTDOWN_SIGNALS = ['SIGINT', 'SIGTERM'] as const;
// In-flight requests get this long to finish before the process gives up on them.
const SHUTDOWN_TIMEOUT_MS = 10_000;
// The trash retention counts in days: once a day is often enough to honor it.
const TRASH_CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;
// Reading new files: soon after an upload, then right away again while files are waiting.
const CONTENT_INDEX_IDLE_DELAY_MS = 5000;
const CONTENT_INDEX_BUSY_DELAY_MS = 200;

try {
	await start();
} catch (error) {
	process.stderr.write(`Failed to start: ${String(error)}\n`);
	process.exitCode = 1;
}

async function start(): Promise<void> {
	const config = loadConfig(process.env);
	const pool = createPool(config.databaseUrl);
	// Discovery fails fast when the provider is down: run `docker compose up -d` first locally.
	const identityProvider = await createOpenIdConnectProvider(config.oidc);
	const storageClient = createS3Client(config.storage);
	const storage = createS3FileStorage(storageClient, config.storage.bucket);
	const signer = createS3DownloadUrlSigner(storageClient, config.storage.bucket);
	// The same kind of signer today; downloads move to another one, the indexer keeps reading storage.
	const contentSigner = createS3DownloadUrlSigner(storageClient, config.storage.bucket);
	const assistantModel =
		config.assistant.apiKey === null
			? unavailableAssistantModel
			: createAnthropicAssistantModel({ apiKey: config.assistant.apiKey, model: config.assistant.model });
	const services = buildAppServices({ pool, identityProvider, storage, signer, assistantModel });
	const app = await buildApp({ config, services });
	const tasks = buildStartupTasks({ pool, storage, contentSigner });
	// The tasks run inside the one API process. With more than one, each would run them: safe (they
	// work under the owner's lock), but wasted; they would then move to a scheduler of their own.
	const cleanupTimer = setInterval(() => void runDailyCleanup(app, tasks), TRASH_CLEANUP_INTERVAL_MS);
	const stopIndexing = startContentIndexing(app, tasks);
	const runningApp = { app, pool, cleanupTimer, stopIndexing };

	// The timer alone does not keep the process up; the server does.
	cleanupTimer.unref();

	for (const signal of SHUTDOWN_SIGNALS) {
		process.once(signal, () => void shutDown(runningApp, signal));
	}

	await app.listen({ host: config.host, port: config.port });
	// Not awaited: the API serves requests while the leftovers go.
	void purgeObjectDeletions(app, tasks).then(() => runDailyCleanup(app, tasks));
}

/**
 * Reads the content of new files in rounds, one round after the other ends (never two at once).
 * Returns what stops it. In production an S3 event and a Lambda take this over.
 */
function startContentIndexing(app: FastifyInstance, tasks: StartupTasks): () => void {
	let timer: NodeJS.Timeout | null = null;
	let isStopped = false;

	function schedule(delayMs: number): void {
		timer = setTimeout(() => void runRound(), delayMs);
		// The timer alone does not keep the process up; the server does.
		timer.unref();
	}

	async function runRound(): Promise<void> {
		const delayMs = await indexContents(app, tasks);

		if (!isStopped) {
			schedule(delayMs);
		}
	}

	schedule(CONTENT_INDEX_IDLE_DELAY_MS);

	return () => {
		isStopped = true;

		if (timer !== null) {
			clearTimeout(timer);
		}
	};
}

// The delay before the next round: short while files are waiting, longer once all are read.
async function indexContents(app: FastifyInstance, tasks: StartupTasks): Promise<number> {
	try {
		const round = await tasks.indexUnreadContents();

		for (const failure of round.failures) {
			app.log.warn({ err: failure.error, fileId: failure.fileId }, 'could not read the content of a file');
		}

		return round.indexed > 0 ? CONTENT_INDEX_BUSY_DELAY_MS : CONTENT_INDEX_IDLE_DELAY_MS;
	} catch (error) {
		// Safe to leave: nothing was half written, and the next round tries the same files again.
		app.log.warn({ err: error }, 'could not run a content indexing round');

		return CONTENT_INDEX_IDLE_DELAY_MS;
	}
}

// What is past its time goes once a day: the trash beyond its retention, then the old history.
async function runDailyCleanup(app: FastifyInstance, tasks: StartupTasks): Promise<void> {
	await purgeExpiredTrash(app, tasks);
	await purgeOldEvents(app, tasks);
}

async function purgeOldEvents(app: FastifyInstance, tasks: StartupTasks): Promise<void> {
	try {
		const deletedEvents = await tasks.purgeOldEvents(new Date());

		app.log.info({ deletedEvents }, 'purged old activity');
	} catch (error) {
		// Safe to leave: what is left is only history, tried again tomorrow.
		app.log.warn({ err: error }, 'could not purge old activity');
	}
}

async function purgeExpiredTrash(app: FastifyInstance, tasks: StartupTasks): Promise<void> {
	try {
		const purged = await tasks.purgeExpiredTrash(new Date());

		app.log.info(purged, 'purged expired trash');
	} catch (error) {
		// Safe to leave: the rows that went are gone, their objects stay queued, the rest waits for tomorrow.
		app.log.warn({ err: error }, 'could not purge expired trash');
	}
}

async function purgeObjectDeletions(app: FastifyInstance, tasks: StartupTasks): Promise<void> {
	try {
		const deletedObjects = await tasks.purgeObjectDeletions();

		app.log.info({ deletedObjects }, 'purged queued object deletions');
	} catch (error) {
		// Safe to leave: the keys stay queued for the owner's next empty or the next start.
		app.log.warn({ err: error }, 'could not purge queued object deletions');
	}
}

async function shutDown(runningApp: RunningApp, signal: NodeJS.Signals): Promise<void> {
	const { app, pool, cleanupTimer, stopIndexing } = runningApp;

	app.log.info({ signal }, 'shutting down');
	clearInterval(cleanupTimer);
	stopIndexing();

	const forceExitTimer = setTimeout(forceExit, SHUTDOWN_TIMEOUT_MS);

	forceExitTimer.unref();
	// Requests first, then the connections they were using.
	await app.close();
	await pool.end();

	function forceExit(): void {
		app.log.error('shutdown timed out, exiting');
		process.exit(1);
	}
}
