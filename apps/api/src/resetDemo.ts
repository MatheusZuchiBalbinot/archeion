import { randomUUID } from 'node:crypto';
import { pino } from 'pino';

import type { ProductEvents } from './application/shared/productEvents';
import { unavailableAssistantModel } from './infrastructure/ai/unavailableAssistantModel';
import { createPool } from './infrastructure/database/database';
import { createLogAccountMailer } from './infrastructure/email/logAccountMailer';
import { createArgon2PasswordHasher } from './infrastructure/security/argon2PasswordHasher';
import { createS3DownloadUrlSigner } from './infrastructure/storage/s3DownloadUrlSigner';
import { createS3Client, createS3FileStorage } from './infrastructure/storage/s3FileStorage';
import { LOG_SERIALIZERS } from './lib/logSerializers';
import { buildResetDemo } from './composition';
import { loadConfig } from './config';

// The reset writes the sample drive, which is not anyone using the product: it counts nothing.
const resetProductEvents: ProductEvents = { record: () => undefined };

/**
 * `pnpm demo:reset-account` locally, `node dist/resetDemo.mjs` in the API's image: the shared
 * demonstration starts over, for a schedule to run every hour. Refused where DEMO_MODE is off, so it
 * never runs against a server that offers no demonstration.
 */
async function resetDemo(): Promise<void> {
	const config = loadConfig(process.env);
	const logger = pino({ level: config.logLevel, serializers: LOG_SERIALIZERS });

	if (!config.isDemoMode) {
		throw new Error('DEMO_MODE is off: there is no demonstration to reset');
	}

	const pool = createPool(config.databaseUrl);
	const storageClient = createS3Client(config.storage);
	const resetDemoAccount = buildResetDemo({
		pool,
		// Nobody signs up nor in here: the demonstration account is made by its fixed address.
		mailer: createLogAccountMailer(logger),
		passwords: createArgon2PasswordHasher(),
		storage: createS3FileStorage(storageClient, config.storage.bucket),
		signer: createS3DownloadUrlSigner(storageClient, config.storage.bucket),
		assistantModel: unavailableAssistantModel,
		productEvents: resetProductEvents,
		failureLog: logger,
		fileTypes: config.fileTypes,
	});

	try {
		const account = await resetDemoAccount(randomUUID());

		logger.info({ userId: account.id }, 'demonstration account reset');
	} finally {
		await pool.end();
	}
}

try {
	await resetDemo();
} catch (error) {
	process.stderr.write(`The demonstration reset failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
	process.exitCode = 1;
}
