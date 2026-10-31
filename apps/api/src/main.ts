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
};

const SHUTDOWN_SIGNALS = ['SIGINT', 'SIGTERM'] as const;
// In-flight requests get this long to finish before the process gives up on them.
const SHUTDOWN_TIMEOUT_MS = 10_000;
// The trash retention counts in days: once a day is often enough to honor it.
const TRASH_CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;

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
	const assistantModel =
		config.assistant.apiKey === null
			? unavailableAssistantModel
			: createAnthropicAssistantModel({ apiKey: config.assistant.apiKey, model: config.assistant.model });
	const services = buildAppServices({ pool, identityProvider, storage, signer, assistantModel });
	const app = await buildApp({ config, services });
	const tasks = buildStartupTasks({ pool, storage });
	const cleanupTimer = setInterval(() => void purgeExpiredTrash(app, tasks), TRASH_CLEANUP_INTERVAL_MS);
	const runningApp = { app, pool, cleanupTimer };

	// The timer alone does not keep the process up; the server does.
	cleanupTimer.unref();

	for (const signal of SHUTDOWN_SIGNALS) {
		process.once(signal, () => void shutDown(runningApp, signal));
	}

	await app.listen({ host: config.host, port: config.port });
	// Not awaited: the API serves requests while the leftovers go.
	void purgeObjectDeletions(app, tasks).then(() => purgeExpiredTrash(app, tasks));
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
	const { app, pool, cleanupTimer } = runningApp;

	app.log.info({ signal }, 'shutting down');
	clearInterval(cleanupTimer);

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
