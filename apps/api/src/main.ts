import type { FastifyInstance } from 'fastify';
import type pg from 'pg';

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
};

const SHUTDOWN_SIGNALS = ['SIGINT', 'SIGTERM'] as const;
// In-flight requests get this long to finish before the process gives up on them.
const SHUTDOWN_TIMEOUT_MS = 10_000;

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
	const services = buildAppServices({ pool, identityProvider, storage, signer });
	const app = await buildApp({ config, services });
	const runningApp = { app, pool };

	for (const signal of SHUTDOWN_SIGNALS) {
		process.once(signal, () => void shutDown(runningApp, signal));
	}

	await app.listen({ host: config.host, port: config.port });
	// Not awaited: the API serves requests while the leftovers go.
	void purgeObjectDeletions(app, buildStartupTasks({ pool, storage }));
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
	const { app, pool } = runningApp;

	app.log.info({ signal }, 'shutting down');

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
