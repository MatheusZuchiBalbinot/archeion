import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { pino } from 'pino';

import { systemClock } from './application/shared/clock';
import { SHUTDOWN_SIGNALS, SHUTDOWN_TIMEOUT_MS } from './constants/archeion';
import { createAnthropicAssistantModel } from './infrastructure/ai/anthropicAssistantModel';
import { unavailableAssistantModel } from './infrastructure/ai/unavailableAssistantModel';
import { createPool } from './infrastructure/database/database';
import { createLogProductEvents } from './infrastructure/observability/logProductEvents';
import { createOpenIdConnectProvider } from './infrastructure/oidc/openIdConnectProvider';
import { createCachingDownloadUrlSigner } from './infrastructure/storage/cachingDownloadUrlSigner';
import { createS3DownloadUrlSigner } from './infrastructure/storage/s3DownloadUrlSigner';
import { createS3Client, createS3FileStorage } from './infrastructure/storage/s3FileStorage';
import { buildApp } from './interfaces/http/app';
import { LOG_SERIALIZERS } from './lib/logSerializers';
import { buildAppServices } from './composition';
import { loadConfig } from './config';

type RunningApp = {
	readonly app: FastifyInstance;
	readonly pool: pg.Pool;
};

try {
	await start();
} catch (error) {
	process.stderr.write(`Failed to start: ${String(error)}\n`);
	process.exitCode = 1;
}

async function start(): Promise<void> {
	const config = loadConfig(process.env);
	const pool = createPool(config.databaseUrl);
	const identityProvider = createOpenIdConnectProvider(config.oidc);
	const storageClient = createS3Client(config.storage);
	const storage = createS3FileStorage(storageClient, config.storage.bucket);
	const storageSigner = createS3DownloadUrlSigner(storageClient, config.storage.bucket);
	const signer = createCachingDownloadUrlSigner(storageSigner, systemClock);
	const eventLogger = pino({ level: config.logLevel, serializers: LOG_SERIALIZERS });
	const assistantModel =
		config.assistant.apiKey === null
			? unavailableAssistantModel
			: createAnthropicAssistantModel({ apiKey: config.assistant.apiKey, model: config.assistant.model, failureLog: eventLogger });
	const productEvents = createLogProductEvents({ logger: eventLogger, saltSecret: config.eventsSaltSecret });
	const services = buildAppServices({
		pool,
		identityProvider,
		storage,
		signer,
		assistantModel,
		productEvents,
		failureLog: eventLogger,
		fileTypes: config.fileTypes,
	});
	const app = await buildApp({ config, services });
	const runningApp = { app, pool };

	for (const signal of SHUTDOWN_SIGNALS) {
		process.once(signal, () => void shutDown(runningApp, signal));
	}

	await app.listen({ host: config.host, port: config.port });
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
