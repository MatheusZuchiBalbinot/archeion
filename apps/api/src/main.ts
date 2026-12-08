import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { pino } from 'pino';

import { systemClock } from './application/shared/clock';
import { SHUTDOWN_SIGNALS, SHUTDOWN_TIMEOUT_MS } from './constants/archeion';
import { createAnthropicAssistantModel } from './infrastructure/ai/anthropicAssistantModel';
import { unavailableAssistantModel } from './infrastructure/ai/unavailableAssistantModel';
import { createPool } from './infrastructure/database/database';
import { createAccountMailer } from './infrastructure/email/accountMailerFromConfig';
import type { ClosableAccountMailer } from './infrastructure/email/transportAccountMailer';
import { createLogProductEvents } from './infrastructure/observability/logProductEvents';
import { createArgon2PasswordHasher } from './infrastructure/security/argon2PasswordHasher';
import { createCachingDownloadUrlSigner } from './infrastructure/storage/cachingDownloadUrlSigner';
import { createS3DownloadUrlSigner } from './infrastructure/storage/s3DownloadUrlSigner';
import { createS3Client, createS3FileStorage } from './infrastructure/storage/s3FileStorage';
import { buildApp } from './interfaces/http/app';
import { LOG_SERIALIZERS } from './lib/logSerializers';
import { buildAppServices } from './composition';
import { loadConfig } from './config';

type RunningApp = {
	readonly app: FastifyInstance;
	readonly mailer: ClosableAccountMailer;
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
	const mailer = createAccountMailer({ ...config.email, appOrigin: config.appOrigin }, eventLogger);
	const services = buildAppServices({
		pool,
		mailer,
		passwords: createArgon2PasswordHasher(),
		storage,
		signer,
		assistantModel,
		productEvents,
		failureLog: eventLogger,
		fileTypes: config.fileTypes,
	});
	const app = await buildApp({ config, services });
	const runningApp = { app, mailer, pool };

	for (const signal of SHUTDOWN_SIGNALS) {
		process.once(signal, () => void shutDown(runningApp, signal));
	}

	await app.listen({ host: config.host, port: config.port });
}

async function shutDown(runningApp: RunningApp, signal: NodeJS.Signals): Promise<void> {
	const { app, mailer, pool } = runningApp;

	app.log.info({ signal }, 'shutting down');

	const forceExitTimer = setTimeout(forceExit, SHUTDOWN_TIMEOUT_MS);

	forceExitTimer.unref();
	// Requests first, then the emails they left going out and the connections they were using.
	await app.close();
	await mailer.close();
	await pool.end();

	function forceExit(): void {
		app.log.error('shutdown timed out, exiting');
		process.exit(1);
	}
}
